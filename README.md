# Clash TProxy 插件（UFI-TOOLS）

这是一个面向 UFI-TOOLS 的 Clash TProxy 插件脚本，用于在中兴随身 WiFi / Android 路由环境中安装并管理 mihomo TProxy 核心。

## 功能

- 一键安装 / 启动 / 停止 / 重启
- 开机自启开关
- 配置上传
- YAML 在线编辑
- Provider 在线编辑
- Provider 缓存清理并重新拉取
- 日志查看
- 面板快捷打开

## 文件说明

- `clash_tproxy_jaison.js`：推荐使用的单文件插件脚本

## 使用方式

1. 在 UFI-TOOLS 插件管理中导入 `clash_tproxy_jaison.js`
2. 打开插件面板，点击“安装”完成核心部署
3. 按需使用“编辑 YAML”或“编辑 Provider”写入你自己的配置
4. 点击“启动”，确认状态为运行中
5. 需要查看面板时，点击标题栏右侧的“打开面板”
6. 如果 Provider 没有更新，点击“清理 Provider 缓存”后重新拉取

## 默认配置说明

- 脚本内的 Provider 默认地址已替换为安全占位值，不包含任何真实订阅链接
- 导入后请先在“编辑 Provider”中填入你自己的订阅地址，再启动使用

## 相关链接

- UFI-TOOLS 项目主页：
  `https://github.com/kanoqwq/UFI-TOOLS`
- mihomo / MetaCubeX 文档：
  `https://wiki.metacubex.one/`

## 作者

- Author: Jaison
- Email: jaison.zeng@gmail.com

## 免责声明

本插件仅用于学习与设备管理自动化。请遵守相关服务协议与当地法律法规，并自行确认配置来源与使用风险。
