window.__ModuleLoader__.load({
  id: '@notmake/dsh-conda-env-selector',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;

    const NS = 'conda-env-selector';
    const PACKAGE_NAME = '@notmake/dsh-conda-env-selector';
    const NAMESPACE = 'condaEnv';

    const zh = {
      'button.title': 'Conda 环境',
      'button.titleWith': 'Conda 环境：{name}',
      'button.titleInherited': 'Conda 环境（继承自父会话）：{name}',
      'button.selectedLabel': 'Conda：{name}',
      'button.none': 'Conda',
      'menu.heading': 'Conda 环境',
      'menu.aria': '选择 Conda 环境',
      'menu.refresh': '刷新',
      'menu.none': '不指定（默认环境）',
      'menu.loading': '加载中…',
      'menu.empty': '未找到 Conda 环境。',
      'menu.error': '无法加载 Conda 环境：{message}',
      'menu.unavailable': 'Conda 服务不可用，请刷新页面后重试。',
      'menu.failed': '选择环境失败：{message}',
      'menu.hint': '也可在输入框输入 /conda use <名称>',
      'menu.warning': '注意：{message}',
      'menu.inheritedNote': '该环境继承自父会话；在这里清除只影响本会话。',
      'menu.itemTitle': '{name} — {prefix}',
    };

    const en = {
      'button.title': 'Conda environment',
      'button.titleWith': 'Conda environment: {name}',
      'button.titleInherited': 'Conda environment (inherited from the parent session): {name}',
      'button.selectedLabel': 'Conda: {name}',
      'button.none': 'Conda',
      'menu.heading': 'Conda environment',
      'menu.aria': 'Select Conda environment',
      'menu.refresh': 'Refresh',
      'menu.none': 'None (default environment)',
      'menu.loading': 'Loading…',
      'menu.empty': 'No Conda environments found.',
      'menu.error': 'Could not load Conda environments: {message}',
      'menu.unavailable': 'The Conda service is unavailable. Refresh the page and try again.',
      'menu.failed': 'Could not select the environment: {message}',
      'menu.hint': 'You can also type /conda use <name> in the composer.',
      'menu.warning': 'Note: {message}',
      'menu.inheritedNote': 'This environment is inherited from the parent session; clearing here affects only this session.',
      'menu.itemTitle': '{name} — {prefix}',
    };

    const CSS = `
.dsc-trigger {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  max-width: 220px;
  height: 32px;
  padding: 6px 10px 6px 11px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 18px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}
.dsc-trigger:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.dsc-trigger:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.dsc-trigger-icon, .dsc-caret { flex: none; }
.dsc-caret { color: var(--dsw-alias-label-secondary); }
.dsc-trigger-label {
  overflow: hidden;
  min-width: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dsc-menu {
  position: fixed;
  z-index: 1000;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  max-width: calc(100vw - 16px);
  padding: 6px;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
}
.dsc-menu-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 4px 6px 8px;
}
.dsc-menu-title {
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dsc-menu-loading {
  flex: none;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsc-icon-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsc-icon-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsc-icon-btn:disabled { opacity: 0.5; cursor: default; }
.dsc-icon-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsc-menu-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 2px;
  min-height: 0;
  overflow-y: auto;
}
.dsc-item {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 30px;
  box-sizing: border-box;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsc-item:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.dsc-item:disabled { opacity: 0.6; cursor: default; }
.dsc-item:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.dsc-item-selected {
  color: var(--dsw-alias-brand-primary);
  font-weight: 500;
}
.dsc-item-name {
  overflow: hidden;
  min-width: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.dsc-item-check { flex: none; }
.dsc-sep {
  flex: none;
  height: 1px;
  margin: 4px 2px;
  background: var(--dsw-alias-border-l1);
}
.dsc-note {
  padding: 6px 8px;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsc-note-error { color: var(--dsw-alias-state-error-primary); }
.dsc-menu-foot {
  flex: none;
  margin-top: 4px;
  padding: 6px 8px 2px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
@media (max-width: 640px) {
  .dsc-trigger { max-width: 150px; }
}
`;

    let remoteFace = null;
    const faceListeners = new Set();

    function getRemoteFace() {
      return remoteFace;
    }

    function setRemoteFace(face) {
      remoteFace = face;
      if (face === null) return;
      for (const listener of faceListeners) {
        try {
          listener(face);
        } catch {
          // A mounted selector that failed to refresh retries on its next open.
        }
      }
    }

    function errorMessage(cause) {
      if (cause !== null && typeof cause === 'object' && 'message' in cause) return String(cause.message);
      return String(cause);
    }

    function failureText(error, fallback) {
      if (error !== null && typeof error === 'object') {
        if (typeof error.message === 'string' && error.message !== '') return error.message;
        if (typeof error.code === 'string' && error.code !== '') return error.code;
      }
      if (typeof error === 'string' && error !== '') return error;
      return fallback;
    }

    function checkIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        className: 'dsc-item-check',
        'aria-hidden': true,
      }, h('path', {
        d: 'M3.2 8.4 6.4 11.5 12.8 4.8',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }));
    }

    function CondaSelector(props) {
      const t = props.t;
      const sessionId = props.sessionId;
      const [open, setOpen] = React.useState(false);
      const [environments, setEnvironments] = React.useState([]);
      const [selected, setSelected] = React.useState(null);
      const [effective, setEffective] = React.useState(null);
      const [warnings, setWarnings] = React.useState([]);
      const [loading, setLoading] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState(null);
      const [position, setPosition] = React.useState(null);
      const buttonRef = React.useRef(null);
      const menuRef = React.useRef(null);
      const requestSeq = React.useRef(0);
      const focusMenuRef = React.useRef(false);

      const load = React.useCallback(async (refresh, silent = false) => {
        const face = getRemoteFace();
        if (face === null || typeof face.list !== 'function') {
          if (!silent) setError(t('menu.unavailable'));
          return;
        }
        const seq = requestSeq.current + 1;
        requestSeq.current = seq;
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        try {
          const envelope = await face.list({ sessionId, refresh: refresh === true });
          if (requestSeq.current !== seq) return;
          if (envelope === null || envelope === undefined || envelope.ok !== true) {
            if (!silent) {
              setError(t('menu.error', {
                message: failureText(envelope !== null && envelope !== undefined ? envelope.error : undefined, 'list-failed'),
              }));
            }
            return;
          }
          const result = envelope.value;
          const own = result !== null && result !== undefined && result.selected !== undefined
            ? result.selected : null;
          setError(null);
          setEnvironments(result !== null && result !== undefined && Array.isArray(result.environments)
            ? result.environments : []);
          setSelected(own);
          setEffective(result !== null && result !== undefined && result.effective !== undefined
            ? result.effective : own);
          setWarnings(result !== null && result !== undefined && Array.isArray(result.warnings)
            ? result.warnings : []);
        } catch (cause) {
          if (requestSeq.current !== seq) return;
          if (!silent) setError(t('menu.error', { message: errorMessage(cause) }));
        } finally {
          if (requestSeq.current === seq) setLoading(false);
        }
      }, [sessionId, t]);

      React.useEffect(() => {
        setEnvironments([]);
        setSelected(null);
        setEffective(null);
        setWarnings([]);
        setError(null);
        setLoading(false);
      }, [sessionId]);

      React.useEffect(() => {
        setError(null);
        if (getRemoteFace() !== null) {
          load(false);
          return undefined;
        }
        const listener = () => {
          load(false);
        };
        faceListeners.add(listener);
        return () => {
          faceListeners.delete(listener);
        };
      }, [load]);

      React.useEffect(() => {
        function refreshSilently() {
          if (typeof document !== 'undefined' && document.hidden) return;
          load(false, true);
        }
        const interval = window.setInterval(refreshSilently, 15_000);
        window.addEventListener('focus', refreshSilently);
        document.addEventListener('visibilitychange', refreshSilently);
        return () => {
          window.clearInterval(interval);
          window.removeEventListener('focus', refreshSilently);
          document.removeEventListener('visibilitychange', refreshSilently);
        };
      }, [load]);

      React.useEffect(() => {
        if (!open) return undefined;
        function updatePosition() {
          const element = buttonRef.current;
          if (element === null) return;
          const rect = element.getBoundingClientRect();
          const viewportWidth = window.innerWidth;
          const viewportHeight = window.innerHeight;
          const width = Math.min(300, Math.max(240, viewportWidth - 16));
          const left = Math.max(8, Math.min(rect.right - width, viewportWidth - width - 8));
          const below = viewportHeight - rect.bottom - 8;
          if (below < 180 && rect.top > 180) {
            setPosition({
              left,
              width,
              bottom: viewportHeight - rect.top + 6,
              maxHeight: Math.min(420, rect.top - 16),
            });
            return;
          }
          setPosition({
            left,
            width,
            top: rect.bottom + 6,
            maxHeight: Math.min(420, Math.max(140, below)),
          });
        }
        function onPointerDown(event) {
          const target = event.target;
          if (buttonRef.current !== null && buttonRef.current.contains(target)) return;
          if (menuRef.current !== null && menuRef.current.contains(target)) return;
          setOpen(false);
        }
        function onKeyDown(event) {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          setOpen(false);
          if (buttonRef.current !== null) buttonRef.current.focus();
        }
        function onResize() {
          setOpen(false);
        }
        function onScroll(event) {
          const target = event.target;
          if (menuRef.current !== null && target !== null && typeof target === 'object'
            && menuRef.current.contains(target)) return;
          setOpen(false);
        }
        updatePosition();
        document.addEventListener('mousedown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('resize', onResize);
        window.addEventListener('scroll', onScroll, true);
        return () => {
          document.removeEventListener('mousedown', onPointerDown, true);
          document.removeEventListener('keydown', onKeyDown, true);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('scroll', onScroll, true);
        };
      }, [open]);

      React.useEffect(() => {
        if (!open || position === null || !focusMenuRef.current) return;
        focusMenuRef.current = false;
        const container = menuRef.current;
        if (container === null) return;
        const target = container.querySelector('button[role="menuitemradio"][aria-checked="true"]:not(:disabled)')
          || container.querySelector('button[role="menuitemradio"]:not(:disabled)');
        if (target !== null) target.focus();
      }, [open, position]);

      function toggleOpen() {
        if (open) {
          setOpen(false);
          return;
        }
        focusMenuRef.current = true;
        setOpen(true);
        load(false);
      }

      async function choose(prefix) {
        const face = getRemoteFace();
        if (face === null || typeof face.select !== 'function' || typeof face.clear !== 'function') {
          setError(t('menu.unavailable'));
          return;
        }
        setBusy(true);
        setError(null);
        try {
          const envelope = prefix === null
            ? await face.clear({ sessionId })
            : await face.select({ sessionId, prefix });
          if (envelope === null || envelope === undefined || envelope.ok !== true) {
            setError(t('menu.failed', {
              message: failureText(envelope !== null && envelope !== undefined ? envelope.error : undefined, 'select-failed'),
            }));
            return;
          }
          const result = envelope.value;
          if (result !== null && result !== undefined && result.ok === false) {
            setError(t('menu.failed', {
              message: result.message !== undefined ? String(result.message) : String(result.error ?? 'select-failed'),
            }));
            return;
          }
          setSelected(result !== null && result !== undefined && result.selected !== undefined
            ? result.selected : null);
          setOpen(false);
          if (buttonRef.current !== null) buttonRef.current.focus();
          await load(false, true);
        } catch (cause) {
          setError(t('menu.failed', { message: errorMessage(cause) }));
        } finally {
          setBusy(false);
        }
      }

      const display = effective;
      const inherited = selected === null && effective !== null;
      const title = display !== null
        ? (inherited
          ? t('button.titleInherited', { name: display.name })
          : t('button.titleWith', { name: display.name }))
        : t('button.title');
      const checkedPrefix = display !== null ? display.prefix : null;
      const showNone = selected !== null || effective === null;

      function onMenuKeyDown(event) {
        if (event.key === 'Tab') {
          setOpen(false);
          if (buttonRef.current !== null) buttonRef.current.focus();
          return;
        }
        const container = menuRef.current;
        if (container === null) return;
        const items = Array.from(container.querySelectorAll('button[role="menuitemradio"]:not(:disabled)'));
        if (items.length === 0) return;
        const current = items.indexOf(document.activeElement);
        let next;
        if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length;
        else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = items.length - 1;
        else return;
        event.preventDefault();
        items[next].focus();
      }

      let menu = null;
      if (open && position !== null && typeof document !== 'undefined'
        && ReactDOM !== undefined && typeof ReactDOM.createPortal === 'function') {
        menu = ReactDOM.createPortal(
          h('div', {
            ref: menuRef,
            className: 'dsc-menu',
            role: 'menu',
            'aria-label': t('menu.aria'),
            onKeyDown: onMenuKeyDown,
            style: {
              left: position.left + 'px',
              width: position.width + 'px',
              top: position.top !== undefined ? position.top + 'px' : 'auto',
              bottom: position.bottom !== undefined ? position.bottom + 'px' : 'auto',
              maxHeight: position.maxHeight + 'px',
            },
          },
          h('div', { className: 'dsc-menu-head' },
            h('span', { className: 'dsc-menu-title' }, t('menu.heading')),
            loading
              ? h('span', { className: 'dsc-menu-loading', role: 'status' }, t('menu.loading'))
              : null,
            h('button', {
              type: 'button',
              className: 'dsc-icon-btn',
              title: t('menu.refresh'),
              'aria-label': t('menu.refresh'),
              disabled: loading || busy,
              onClick: () => load(true),
            }, h('svg', {
              viewBox: '0 0 16 16',
              width: 14,
              height: 14,
              'aria-hidden': true,
            }, h('path', {
              d: 'M13 8a5 5 0 1 1-1.5-3.5M13 2.5V5h-2.5',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 1.4,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }))),
          ),
          h('div', { className: 'dsc-menu-body' },
            error !== null
              ? h('div', { className: 'dsc-note dsc-note-error', role: 'alert' }, error)
              : null,
            warnings.map((warning, index) => h('div', {
              className: 'dsc-note',
              key: 'warning-' + index,
            }, t('menu.warning', { message: warning }))),
            inherited
              ? h('div', { className: 'dsc-note' }, t('menu.inheritedNote'))
              : null,
            showNone
              ? h('button', {
                type: 'button',
                className: 'dsc-item' + (effective === null ? ' dsc-item-selected' : ''),
                role: 'menuitemradio',
                'aria-checked': effective === null,
                tabIndex: -1,
                disabled: busy || loading,
                onClick: () => choose(null),
              },
              h('span', { className: 'dsc-item-name' }, t('menu.none')),
              effective === null ? checkIcon() : null)
              : null,
            h('div', { className: 'dsc-sep', role: 'separator' }),
            loading && environments.length === 0
              ? h('div', { className: 'dsc-note' }, t('menu.loading'))
              : environments.length === 0
                ? (error !== null ? null : h('div', { className: 'dsc-note' }, t('menu.empty')))
                : environments.map((environment) => {
                  const active = checkedPrefix !== null && checkedPrefix === environment.prefix;
                  const itemTitle = t('menu.itemTitle', { name: environment.name, prefix: environment.prefix });
                  return h('button', {
                    type: 'button',
                    key: environment.prefix,
                    className: 'dsc-item' + (active ? ' dsc-item-selected' : ''),
                    role: 'menuitemradio',
                    'aria-checked': active,
                    'aria-label': itemTitle,
                    title: itemTitle,
                    tabIndex: -1,
                    disabled: busy || loading,
                    onClick: () => choose(environment.prefix),
                  },
                  h('span', { className: 'dsc-item-name' }, environment.name),
                  active ? checkIcon() : null);
                }),
          ),
          h('div', { className: 'dsc-menu-foot' }, t('menu.hint')),
          ),
          document.body,
        );
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', {
          ref: buttonRef,
          type: 'button',
          className: 'dsc-trigger',
          title: title,
          'aria-label': title,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          onClick: toggleOpen,
        },
        h('svg', {
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          className: 'dsc-trigger-icon',
          'aria-hidden': true,
        },
        h('path', {
          d: 'M8 1.7 13.5 4.8v6.4L8 14.3 2.5 11.2V4.8L8 1.7Z',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M2.7 4.9 8 7.9l5.3-3M8 7.9v6.2',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        })),
        h('span', { className: 'dsc-trigger-label' }, display !== null
          ? t('button.selectedLabel', { name: display.name })
          : t('button.none')),
        h('svg', {
          viewBox: '0 0 16 16',
          width: 12,
          height: 12,
          className: 'dsc-caret',
          'aria-hidden': true,
        }, h('path', {
          d: 'M4 6.2 8 10l4-3.8',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        })),
        ),
        menu,
      );
    }

    function strictCodec(typeSymbol, parse) {
      return { mode: 'strict', typeSymbol, create: () => ({ parse }) };
    }

    function passthrough(value) {
      return value;
    }

    const LIST_REQUEST_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/list:request`, passthrough);
    const LIST_RESULT_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/list:result`, passthrough);
    const SELECT_REQUEST_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/select:request`, passthrough);
    const SELECT_RESULT_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/select:result`, passthrough);
    const CLEAR_REQUEST_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/clear:request`, passthrough);
    const CLEAR_RESULT_CODEC = strictCodec(`${PACKAGE_NAME}#${NAMESPACE}/clear:result`, passthrough);

    // Hand-written Host-for-Client contribution. The Gateway's source-mode
    // discovery serves the matching Host methods without generated artifacts;
    // this descriptor only has to carry the strict codec shape `$mount` reads.
    const CONTRIBUTION = {
      package: PACKAGE_NAME,
      descriptors: [
        {
          id: `${PACKAGE_NAME}#${NAMESPACE}/list`,
          service: NAMESPACE,
          namespace: NAMESPACE,
          method: 'list',
          invocation: { kind: 'direct' },
          parameters: [{
            name: 'request',
            wire: 'request',
            source: 'json',
            codec: LIST_REQUEST_CODEC,
          }],
          result: LIST_RESULT_CODEC,
          description: 'List Conda environments and the selected environment for one session.',
        },
        {
          id: `${PACKAGE_NAME}#${NAMESPACE}/select`,
          service: NAMESPACE,
          namespace: NAMESPACE,
          method: 'select',
          invocation: { kind: 'direct' },
          parameters: [{
            name: 'request',
            wire: 'request',
            source: 'json',
            codec: SELECT_REQUEST_CODEC,
          }],
          result: SELECT_RESULT_CODEC,
          description: 'Select a Conda environment by prefix for one session.',
        },
        {
          id: `${PACKAGE_NAME}#${NAMESPACE}/clear`,
          service: NAMESPACE,
          namespace: NAMESPACE,
          method: 'clear',
          invocation: { kind: 'direct' },
          parameters: [{
            name: 'request',
            wire: 'request',
            source: 'json',
            codec: CLEAR_REQUEST_CODEC,
          }],
          result: CLEAR_RESULT_CODEC,
          description: 'Clear the Conda environment selection for one session.',
        },
      ],
    };

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'conda-env-selector: dictionaries');

        ctx.inject(['remote'], (scope) => {
          const remote = scope.remote;
          if (remote === undefined || typeof remote.$mount !== 'function') return;
          let disposed = false;
          let release = null;
          scope.effect(() => () => {
            disposed = true;
            if (release !== null) {
              release();
              release = null;
            }
          });
          remote.$mount(CONTRIBUTION).then((dispose) => {
            if (disposed) {
              dispose();
              return;
            }
            release = dispose;
          }).catch(() => {});
        });

        ctx.inject(['remote', 'remote.' + NAMESPACE], (scope) => {
          const face = scope.remote !== undefined ? scope.remote[NAMESPACE] : undefined;
          if (face === undefined) return;
          setRemoteFace(face);
          scope.effect(() => () => {
            if (remoteFace === face) setRemoteFace(null);
          });
        });

        const t = ctx.locale.bind(NS);
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'conda-env-selector',
          order: 15,
          locale: NS,
          label: () => t('button.title'),
        }, CondaSelector));
      },
    };
  },
});
