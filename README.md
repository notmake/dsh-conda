# dsh-conda-env-selector

[![GitHub](https://img.shields.io/badge/GitHub-notmake%2Fdsh--conda-black?logo=github)](https://github.com/notmake/dsh-conda)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A Conda environment selector for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It adds a **Conda** control to the conversation header, stores one selected environment per session, and tells the model which environment to use in every turn.

[中文说明](README.zh.md)

![Conda environment selector in the conversation header](docs/preview.svg)

## Features

- **Header selector** — a compact `Conda` control sits beside the other conversation-header utilities. Open it to list local Conda environments and pick one.
- **Per-session selection** — the choice is saved under the Harness home and restored after a restart. Delegated subagents inherit the nearest parent session's selection.
- **Model-aware** — the selected environment is restated in every turn's runtime context and exposed to shell tools as `DSH_CONDA_ENV`, `DSH_CONDA_PREFIX`, and `DSH_CONDA_PYTHON`.
- **`/conda` command** — inspect, list, select, and clear environments without sending a normal message.
- **`conda_env` tool** — the model can list, inspect, select, or clear the environment for the current session.
- **Local only** — reads the local Conda installation/environment list and writes only its own state file; no network requests.

## Requirements

- DeepSeek Harness `^0.3.0-rc.4` (tested with `0.3.0-rc.4`)
- Node.js `>=22.12.0`
- A working `conda` installation (the DSH process must be able to run `conda env list --json`, or have `~/.conda/environments.txt`)

## Install

The plugin is distributed from GitHub; no npm package is required. From a terminal:

```sh
dsh plugin --profile web add https://github.com/notmake/dsh-conda
```

You can also open **Plugins → Add plugin**, enter `https://github.com/notmake/dsh-conda`, and confirm. After installation, refresh the Web UI.

## Usage

### Header selector

Open any non-empty session and click the **Conda** control in the header utilities (next to the other header buttons). Pick an environment from the list. The button then shows `Conda: <name>`.

- Use **None (default environment)** to clear the selection for the current session.
- Use the refresh button in the menu to rescan Conda environments.
- If the selection is inherited from a parent session, the menu shows that explicitly.

### `/conda` command

```text
/conda                       show the current selection and available environments
/conda list [filter]         list Conda environments
/conda use <name|prefix>     select an environment (or /conda <name> as shorthand)
/conda clear                 clear this session's selection
/conda help                  show help
```

### `conda_env` tool

The model can call `conda_env` with `action: "list" | "get" | "set" | "clear"` (and `name` for `set`, accepting an environment name or absolute prefix).

### How the selection takes effect

Every bash call in DSH starts a fresh shell, so the plugin does **not** permanently modify `PATH` or run `conda activate`. Instead, the selected environment is injected into the model's runtime context, and shell calls expose:

```sh
echo "$DSH_CONDA_ENV"      # e.g. pytorch
echo "$DSH_CONDA_PREFIX"   # e.g. /home/me/anaconda3/envs/pytorch
echo "$DSH_CONDA_PYTHON"   # e.g. /home/me/anaconda3/envs/pytorch/bin/python
```

The model is instructed to use `conda run -p "<prefix>" <command>` or the absolute Python path. Using the prefix avoids ambiguity when two roots have environments with the same name.

## State and privacy

- Selection is stored in `$DSH_HOME/conda-env-selector.json` (defaults to `~/.dsh/conda-env-selector.json`), keyed by session id. The file is removed when no session has a selection.
- Selections are not written to the session event log; they survive restarts through this file only.
- Environment discovery reads `~/.conda/environments.txt`, `~/.anaconda/environments.txt`, or `conda env list --json`; it never reads project files.
- No data is sent anywhere and no network requests are made by the plugin.

## Optional configuration

The plugin row accepts these optional fields in the profile's `cordis.patch.yml`:

```yaml
- id: conda-env-selector
  name: '@notmake/dsh-conda-env-selector'
  config:
    condaCommand: conda        # conda executable name or absolute path
    listTtlMs: 60000           # environment-list cache lifetime (ms)
    probeTimeoutMs: 10000      # total budget for probing conda (ms)
    dshHome: /home/me/.dsh     # override the Harness home for the state file
```

## Known limitations

- Shell calls are not wrapped; the model has to follow the runtime-context guidance (`conda run -p ...` or the absolute Python path) to run Python/CLI tools inside the selected environment.
- Windows support is best-effort (`python.exe` and `Scripts/conda.exe` paths) and has not been tested here.
- Deleted environments are reported in the menu and skipped by the runtime context/shell facts; stale state entries are not removed automatically.

## Development

```sh
git clone https://github.com/notmake/dsh-conda.git
cd dsh-conda-env-selector
npm install
npm test
npm run check
```

The bundle is plain JavaScript with no build step: `index.js` is the Host half, `client.js` is the browser half loaded through `window.__ModuleLoader__`. Tests live in `test/` and use only Node's test runner plus the declared dev dependencies.

## License

[MIT](LICENSE) © 2026 notmake
