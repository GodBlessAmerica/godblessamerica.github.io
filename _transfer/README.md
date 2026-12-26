# 双人互传中继

页面在 tools/transfer/index.html。_transfer 目录用于服务器部署。请勿把证书或私钥提交到仓库。

在自己的 Ubuntu 主机使用受维护的 Node.js 22 或更新 LTS，无需 npm install。将 relay.mjs 安装到 /opt/transfer/relay.mjs，确认 node 路径。以下为 /etc/systemd/system/transfer.service 示例。

```ini
[Unit]
Description=Private transfer relay
After=network.target
[Service]
DynamicUser=yes
ExecStart=/usr/bin/node /opt/transfer/relay.mjs
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
MemoryMax=256M
[Install]
WantedBy=multi-user.target
```

执行 sudo systemctl daemon-reload 和 sudo systemctl enable --now transfer。
在已有有效 HTTPS 证书的 Nginx server 中添加以下配置。先在 http 块定义 limit_req_zone $binary_remote_addr zone=transfer:10m rate=30r/s; 。用 sudo nginx -t 检查通过后再 reload。

```nginx
location ^~ /transfer-api/ {
    limit_req zone=transfer burst=60 nodelay;
    access_log off;
    client_max_body_size 360k;
    client_body_buffer_size 384k;
    proxy_pass http://127.0.0.1:8787/;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 75s;
    gzip off;
}
```

两端填写 https://你的域名/transfer-api/ 。确认可用后可在 HTML 的 defaultRelay 中设为默认。默认允许 https://godblessamerica.github.io 页面，其他站点需设置服务的 ORIGIN 环境变量。直连反向代理，不要使用缓存或会缓冲响应的 CDN。不要开放 8787 公网端口。

## 使用边界

- 每次使用新生成的 128 位随机口令，通过可信渠道分享。服务端收到口令的 SHA-256 派生房间标识，弱口令可被离线猜测。浏览器用 HKDF 和 AES-256-GCM 加密，双方随机挑战确认后派生会话密钥。没有前向保密，协议未经独立审计。
- 中继可观察双方地址、时序和大小。服务代码不写消息到磁盘。Origin 仅限制浏览器，不能阻止脚本滥用。私人部署建议在 Nginx 上限制来源 IP 或放入自有 VPN，并设置流量告警。不要公开运营无鉴权中继。
- 最多 32 房间，等待约 3 分钟，房间从创建起约 1 小时，双向累计编码后 256 MiB。每次文件 64 MiB，接收端在内存中组装。断线无续传，双方重新生成同一个新口令配对。正在接收时请留在前台。回执仅表示对方浏览器已组装内容。
- 验收时用两个不同网络分别发文字和文件，核对文件哈希、回执和断开提示。若配对一直等待，检查 Nginx 缓冲、证书和 Origin。
