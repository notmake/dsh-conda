# dsh-conda-env-selector

[![GitHub](https://img.shields.io/badge/GitHub-notmake%2Fdsh--conda-black?logo=github)](https://github.com/notmake/dsh-conda)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

一个为 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）设计的 Conda 环境选择器。它在会话头部添加一个 **Conda** 控件，按会话保存所选环境，并在每一轮把当前环境告知模型。

[English](README.md)

![会话头部的 Conda 环境选择器](docs/preview.svg)

## 功能

- **头部选择器** —— 会话头部工具区中的 `Conda` 控件，打开后可列出本机 Conda 环境并选择。
- **按会话保存** —— 选择保存在 Harness 主目录下，重启后保留；子代理会继承最近的父会话选择。
- **让模型感知** —— 每轮运行时上下文都会写明当前环境，并在 shell 调用中提供 `DSH_CONDA_ENV`、`DSH_CONDA_PREFIX`、`DSH_CONDA_PYTHON` 三个变量。
- **`/conda` 命令** —— 不发送普通消息即可查看、列出、选择和清除环境。
- **`conda_env` 工具** —— 模型可以列出、查看、选择或清除当前会话的环境。
- **纯本地** —— 只读取本机 Conda 安装/环境列表，只写自己的状态文件，不联网。

## 环境要求

- DeepSeek Harness `^0.3.0-rc.4`（已在 `0.3.0-rc.4` 测试）
- Node.js `>=22.12.0`
- 可用的 `conda`（DSH 进程能运行 `conda env list --json`，或存在 `~/.conda/environments.txt`）

## 安装

插件通过 GitHub 仓库分发，不需要 npm 包。终端中执行：

```sh
dsh plugin --profile web add https://github.com/notmake/dsh-conda
```

也可以在 **Plugins → Add plugin** 中输入 `https://github.com/notmake/dsh-conda` 并确认。安装完成后刷新 Web UI。

## 使用

### 头部选择器

打开任意非空会话，点击头部工具区的 **Conda** 控件，选择环境即可。选择后按钮显示 `Conda: <环境名>`。

- **不指定（默认环境）**：清除当前会话的选择。
- 菜单中的刷新按钮：重新扫描 Conda 环境。
- 如果当前环境继承自父会话，菜单会给出提示。

### `/conda` 命令

```text
/conda                      查看当前选择与可用环境
/conda list [过滤词]        列出 Conda 环境
/conda use <名称或路径>     选择环境（也可直接 /conda <名称>）
/conda clear                清除本会话的选择
/conda help                 查看帮助
```

### `conda_env` 工具

模型可调用 `conda_env`，`action` 支持 `list` / `get` / `set` / `clear`；`set` 的 `name` 可以是环境名或绝对前缀。

### 选择如何生效

DSH 每次 bash 调用都会启动全新的 shell，因此插件**不会**永久修改 `PATH` 或执行 `conda activate`。插件会把所选环境注入每轮的模型运行时上下文，并在 shell 调用中提供：

```sh
echo "$DSH_CONDA_ENV"      # 例如 pytorch
echo "$DSH_CONDA_PREFIX"   # 例如 /home/me/anaconda3/envs/pytorch
echo "$DSH_CONDA_PYTHON"   # 例如 /home/me/anaconda3/envs/pytorch/bin/python
```

模型会被告知使用 `conda run -p "<前缀>" <命令>` 或绝对 Python 路径。使用前缀可以避免多个 root 下有同名环境时的歧义。

## 状态与隐私

- 选择保存在 `$DSH_HOME/conda-env-selector.json`（默认 `~/.dsh/conda-env-selector.json`），按会话 ID 键控；没有任何选择时会删除该文件。
- 选择不写入会话事件日志，仅通过该文件在重启后恢复。
- 环境发现读取 `~/.conda/environments.txt`、`~/.anaconda/environments.txt` 或 `conda env list --json`，不读取项目文件。
- 插件不向外发送数据，也不发起网络请求。

## 可选配置

可在 profile 的 `cordis.patch.yml` 中给该插件行添加可选的 `config`：

```yaml
- id: conda-env-selector
  name: '@notmake/dsh-conda-env-selector'
  config:
    condaCommand: conda        # conda 可执行文件名或绝对路径
    listTtlMs: 60000           # 环境列表缓存时间（毫秒）
    probeTimeoutMs: 10000      # 探测 conda 的总时间预算（毫秒）
    dshHome: /home/me/.dsh     # 覆盖状态文件所用的 Harness 主目录
```

## 已知限制

- 不会包装 shell 命令；模型需要按运行时上下文的提示使用 `conda run -p ...` 或绝对 Python 路径，才能让 Python/CLI 工具运行在所选环境中。
- Windows 支持为尽力实现（`python.exe`、`Scripts/conda.exe` 路径），尚未在 Windows 上测试。
- 被删除的环境会在菜单中提示，并在运行时上下文/shell 变量中跳过；过期的状态条目不会自动清理。

## 开发

```sh
git clone https://github.com/notmake/dsh-conda.git
cd dsh-conda-env-selector
npm install
npm test
npm run check
```

这个 bundle 是纯 JavaScript，无构建步骤：`index.js` 是 Host 半区，`client.js` 是通过 `window.__ModuleLoader__` 加载的浏览器半区。测试位于 `test/`，只使用 Node 内置测试运行器和声明的开发依赖。

## 许可证

[MIT](LICENSE) © 2026 notmake
