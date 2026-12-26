// Node.js 22+, no packages. Bind only behind a TLS reverse proxy.
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
const rooms=new Map(), clients=new Map()
const origin=process.env.ORIGIN || 'https://godblessamerica.github.io'
function remove(room){
  if(rooms.get(room.id)!==room)return
  rooms.delete(room.id)
  for(const c of room.members){
    clients.delete(c.token)
    c.res.end()
  }
}
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const fail=n=>{res.writeHead(n);res.end()}
  if(req.headers.origin!==origin)return fail(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  if(req.method!=='POST'||req.headers['content-type']!=='text/plain')return fail(400)
  let body=''
  try{
    for await(const part of req){
      body+=part.toString('latin1')
      if(body.length>360000)return fail(413)
    }
  }catch{return fail(400)}
  if(req.url==='/join'){
    if(!/^[a-f0-9]{64}$/.test(body))return fail(400)
    let room=rooms.get(body)
    if(!room){
      if(rooms.size>=32)return fail(503)
      room={id:body,members:[],created:Date.now(),bytes:0}
      rooms.set(body,room)
    }
    if(room.members.length>=2)return fail(409)
    const token=randomBytes(24).toString('hex')
    const c={room,res,token}
    room.members.push(c)
    clients.set(token,c)
    res.on('close',()=>remove(room))
    res.writeHead(200,{'Content-Type':'text/plain','X-Accel-Buffering':'no'})
    res.write('token '+token+'\n')
    if(room.members.length===2){
      const salt=randomBytes(24).toString('hex')
      room.members.forEach((p,i)=>p.res.write('pair '+i+' '+salt+'\n'))
    }
    return
  }
  if(req.url!=='/send')return fail(404)
  const [token,data]=body.split(':')
  const c=clients.get(token)
  if(!c||!data||!/^[A-Za-z0-9+/=]+$/.test(data))return fail(400)
  const peer=c.room.members.find(p=>p!==c)
  if(!peer)return fail(410)
  c.room.bytes+=data.length
  if(c.room.bytes>256*1024*1024||peer.res.writableLength>1500000){
    remove(c.room);return fail(429)
  }
  peer.res.write(data+'\n')
  fail(204)
})
setInterval(()=>{
  for(const r of rooms.values()){
    if(Date.now()-r.created>(r.members.length===1?180000:3600000))remove(r)
    else for(const c of r.members)c.res.write('\n')
  }
},12000)
server.listen(8787,'127.0.0.1')
