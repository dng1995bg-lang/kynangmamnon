#!/bin/bash
cd "$(dirname "$0")"
echo "🌸 Đang khởi động Vuihoccungcon tại http://127.0.0.1:8088 ..."
(sleep 1 && open "http://127.0.0.1:8088") &
python3 server.py
