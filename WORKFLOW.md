# 发布工作流

本机已登录 GitHub（账号 `yst1511`，token 存在 macOS 钥匙串），**不需要重复登录或验证账号**。

## 一键发布

```bash
cd /tmp/review && ./push.sh "提交说明"
```

`push.sh` 做四件事：设好 HOME → 提交 → 推送 → 等 Pages 构建完并核对线上文件。

## 为什么必须设 HOME

这个执行环境的 `HOME` 默认是 `/tmp/rev/home`，而 `gh` 的登录态在 `/Users/yst/.config/gh/hosts.yml`。
`HOME` 不对时 `gh` 会谎报「You are not logged into any GitHub hosts」，`git push` 会报：

```
fatal: could not read Username for 'https://github.com': Operation not permitted
```

**这不是账号失效，只是路径没找对。** 设 `export HOME=/Users/yst` 即可，不要重新登录。

## 手动命令

```bash
export HOME=/Users/yst
cd /tmp/review

# 推送（用 gh 当 git 凭据助手，从钥匙串取 token）
git -c credential.helper='!gh auth git-credential' push origin main

# 查远端 / 查仓库信息（gh 在这套环境里常需显式给 token）
GH_TOKEN=$(gh auth token) gh api repos/yst1511/accounting --jq '{private,has_pages}'
```

## 发布位置

| 项 | 值 |
|---|---|
| 仓库 | https://github.com/yst1511/accounting |
| 线上 | https://yst1511.github.io/accounting/ |
| Pages 源 | `main` 分支，根目录，公开仓库 |

推送后 Pages 自动构建，约 30 秒生效。

## 推送后自检

```bash
for f in "" app.js style.css manifest.json; do
  curl -s -o /dev/null -w "/${f:-} %{http_code}\n" "https://yst1511.github.io/accounting/$f"
done
```

四个都应返回 200，且 `index.html` 里应能看到 `app.js` / `style.css` 外链（确认不是旧的单文件内联版）。

## 手机验收

用 iPhone 的 **Safari**（iOS 上「添加到主屏幕」只认 Safari，Chrome 不行）打开线上地址 → 分享 → 添加到主屏幕。
localStorage 绑定域名，换地址不会自动迁移数据，先在旧地址「更多 → 导出全部 (JSON)」再导入。
