# 查看当前运行版本

登录页及各应用页面底部显示当前运行镜像的版本与 7 位提交 SHA。将鼠标停在版本文字上，可查看完整提交 SHA 和 UTC 构建时间。页面首次打开时读取一次同源 `/version.json`，不访问 GitHub，也不判断远端是否存在更新。

GitHub Actions 的 `v*` 标签构建显示原标签（例如 `v1.2.3`）；其他构建显示 `build.RUN_NUMBER.RUN_ATTEMPT`（例如 `build.42.2`）。两个镜像仓库共享同一次工作流生成的版本、完整 `github.sha` 和 UTC 时间。相同提交重新运行工作流会产生新的构建编号或时间。

本地静态文件及直接 `docker build` 默认显示 `dev`，完整提交与时间留空，不推测提交。可显式传入可信的来源信息：

```sh
docker build -t yunkan-ui:local \
  --build-arg BUILD_VERSION=local-test \
  --build-arg BUILD_REVISION=FULL_COMMIT_SHA \
  --build-arg BUILD_BUILT_AT=2026-01-01T00:00:00Z .
```

这些值在镜像构建时写入 `/app/public/version.json`；运行时环境变量不会修改已烘焙的版本。挂载整个 `/app/public` 会覆盖镜像静态资源及版本文件，应使用与目标镜像一致的文件。

## 更新与核对

在 GitHub Actions 确认目标提交的镜像发布成功后，拉取正在使用的仓库与标签，并重建容器。例如已有 Compose 部署：

```sh
docker compose pull
docker compose up -d --force-recreate
```

普通 Docker 部署先运行 `docker pull ghcr.io/s1oz/yunkan-ui:latest`（或实际使用的 Docker Hub 地址/版本标签），然后用原有端口、卷、网络与环境参数删除并重建对应容器。仅重启旧容器仍会使用原镜像。

刷新页面，把页脚 SHA 与该次 GitHub Actions 构建的提交 SHA 比较；也可访问同源 `/version.json` 获取完整值。`latest` 是可移动标签，页脚只报告当前运行构建。若显示“版本信息暂不可用”，请检查 `/version.json` 的响应、反向代理缓存和静态资源挂载，再核对容器使用的镜像。
