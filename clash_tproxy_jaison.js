// File: clash_tproxy_jaison.js
// Author: Jaison
// Email: jaison.zeng@gmail.com
//<script>
(() => {
  const CLASH_ROOT = '/data/clash';
  const CONFIG_PATH = '/data/clash/Proxy/config.yaml';
  const BOOT_SCRIPT = '/sdcard/ufi_tools_boot.sh';
  const LOG_PATH = '/sdcard/Clash内核日志.txt';
  const DOWNLOAD_URL =
    'https://pan.kanokano.cn/d/UFI-TOOLS-UPDATE/plugins/mihomo-tproxy.zip';
  const SAFE_PROVIDER_PLACEHOLDER = 'https://ryanvanson.github.io/emptyyaml/empty.yaml';

  const PROVIDER_GROUPS = [
    {
      key: 'front',
      title: '前置订阅',
      note: '链式前置使用',
      prefix: '前置_订阅',
      pathPrefix: './providers/front_sub',
      defaultUrls: Array(5).fill(SAFE_PROVIDER_PLACEHOLDER),
    },
    {
      key: 'normal',
      title: '普通订阅',
      note: '非链式直连使用',
      prefix: '普通_订阅',
      pathPrefix: './providers/normal_sub',
      defaultUrls: Array(5).fill(SAFE_PROVIDER_PLACEHOLDER),
    },
    {
      key: 'land',
      title: '落地订阅',
      note: '会保留 dialer-proxy 覆写',
      prefix: '落地_订阅',
      pathPrefix: './providers/land_sub',
      overrideDialerProxy: '⛓️ 链式前置',
      defaultUrls: Array(5).fill(SAFE_PROVIDER_PLACEHOLDER),
    },
  ];

  const wait = (ms = 100) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });

  const randomId = (prefix = 'mm2') =>
    `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

  const shell = async (script, timeout) => runShellWithRoot(script, timeout);

  const checkRoot = async () => {
    const res = await shell('whoami');
    return !!(res.content && res.content.includes('root'));
  };

  const checkInstalled = async () => {
    const res = await shell(`
      ls ${CLASH_ROOT}/Scripts/Clash.Service
    `);
    return !!(res.success && res.content && res.content.includes('Clash.Service'));
  };

  const checkRunning = async () => {
    const status = await shell('pgrep Clash');
    return !!(status.content && String(status.content).trim());
  };

  const checkBootEnabled = async () => {
    const res = await shell(`
      grep -q '${CLASH_ROOT}/Scripts/Clash.Service start' ${BOOT_SCRIPT}
      echo $?
    `);
    return String(res.content || '').trim() == '0';
  };

  const escapeRegExp = (value) =>
    String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const escapeHtml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const escapeYamlString = (value) =>
    String(value ?? '').replaceAll('\\', '\\\\').replaceAll('"', '\\"');

  const getDefaultProviderItems = () =>
    PROVIDER_GROUPS.flatMap((group) =>
      group.defaultUrls.map((url, index) => ({
        groupKey: group.key,
        groupTitle: group.title,
        note: group.note,
        name: `${group.prefix}${index + 1}`,
        slot: index + 1,
        path: `${group.pathPrefix}${index + 1}.yaml`,
        url,
        overrideDialerProxy: group.overrideDialerProxy || '',
      })),
    );

  const getProviderCacheTargets = () => {
    const relativePaths = [
      ...new Set(
        getDefaultProviderItems().map((item) => String(item.path || '').replace(/^\.\//, '')),
      ),
    ].filter(Boolean);

    return relativePaths.flatMap((relativePath) => [
      `${CLASH_ROOT}/Proxy/${relativePath}`,
      `${CLASH_ROOT}/${relativePath}`,
    ]);
  };

  const readConfigText = async () => {
    const res = await shell(`
      timeout 5s awk '{print}' ${CONFIG_PATH}
    `);
    if (!res.success) {
      throw new Error('读取当前 config.yaml 失败');
    }
    return res.content || '';
  };

  const readLogText = async () => {
    const res = await shell(`
      timeout 2s awk '{print}' ${LOG_PATH} | tail -n 200
    `);
    if (!res.success) {
      throw new Error('读取日志失败');
    }
    return res.content || '';
  };

  const uploadConfigFile = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const uploadRes = await (
      await fetch(`${KANO_baseURL}/upload_img`, {
        method: 'POST',
        headers: common_headers,
        body: formData,
      })
    ).json();

    if (!uploadRes.url) {
      throw new Error(uploadRes.error || '上传失败');
    }

    const moved = await shell(`
      ls /data/data/com.minikano.f50_sms/files/${uploadRes.url}
      mv /data/data/com.minikano.f50_sms/files/${uploadRes.url} ${CONFIG_PATH}
    `);

    if (!moved.success) {
      throw new Error('移动 config.yaml 失败');
    }
    return true;
  };

  let runningTitle = null;
  let bootBtn = null;
  let startBtn = null;
  let restartBtn = null;

  const refreshStatus = async () => {
    const running = await checkRunning();
    if (runningTitle) {
      runningTitle.innerHTML = running ? '猫猫 - 运行中' : '猫猫 - 已停止';
    }
    if (bootBtn) {
      const enabled = await checkBootEnabled().catch(() => false);
      bootBtn.style.background = enabled ? 'var(--dark-btn-color-active)' : '';
    }
    return running;
  };
  const panelUrl = () => `http://${UFI_DATA?.lan_ipaddr || '192.168.0.1'}:7788/ui/`;

  const ensureReady = async (needInstalled = true) => {
    if (!(await checkRoot())) {
      createToast('没有开启高级功能，无法使用', 'red');
      return false;
    }
    if (needInstalled && !(await checkInstalled())) {
      createToast('还没有安装猫猫，请先安装', 'red');
      return false;
    }
    return true;
  };

  const applyUploadedConfig = async (file) => {
    try {
      await uploadConfigFile(file);
      const running = await checkRunning();
      createToast(running ? '配置已上传，正在重启核心...' : '配置已上传，正在启动核心...', 'green');
      if (running) {
        restartBtn && restartBtn.click();
      } else {
        startBtn && startBtn.click();
      }
      return true;
    } catch (error) {
      console.error(error);
      createToast(`配置上传失败: ${error.message || error}`, 'red');
      return false;
    }
  };

  const saveConfigText = async (text) => {
    const file = new File([text], 'config.yaml', { type: 'text/plain' });
    return applyUploadedConfig(file);
  };

  const showTextDialog = ({
    title,
    content = '',
    height = '60vh',
    saveText = '',
    onSave = null,
    extraButtons = [],
  }) => {
    const closeId = randomId('close');
    const saveId = randomId('save');
    const innerId = randomId('inner');
    const extraHtml = extraButtons
      .map(
        (btn) =>
          `<button id="${btn.id}" style="font-size:.64rem">${escapeHtml(btn.text)}</button>`,
      )
      .join('');

    const { el, close } = createFixedToast(
      randomId('dialog'),
      `
        <div style="pointer-events:all;width:86vw;max-width:980px">
          <div class="title" style="margin:0">${escapeHtml(title)}</div>
          <div id="${innerId}" style="margin:10px 0"></div>
          <div style="text-align:right">
            ${extraHtml}
            ${
              onSave
                ? `<button id="${saveId}" style="font-size:.64rem">${escapeHtml(saveText || '保存')}</button>`
                : ''
            }
            <button id="${closeId}" style="font-size:.64rem">关闭</button>
          </div>
        </div>
      `,
    );

    const textarea = document.createElement('textarea');
    textarea.style.width = '100%';
    textarea.style.height = height;
    textarea.style.maxHeight = height;
    textarea.style.border = 'none';
    textarea.style.background = '#000000cc';
    textarea.style.color = '#0f0';
    textarea.style.boxSizing = 'border-box';
    textarea.style.fontFamily = '"PingFang SC","Microsoft YaHei",sans-serif';
    textarea.style.lineHeight = '1.45';
    textarea.value = content;
    el.querySelector(`#${innerId}`).appendChild(textarea);

    el.querySelector(`#${closeId}`).onclick = () => close();
    extraButtons.forEach((btn) => {
      el.querySelector(`#${btn.id}`).onclick = () => btn.onClick(textarea, close);
    });
    if (onSave) {
      el.querySelector(`#${saveId}`).onclick = async () => {
        await onSave(textarea.value, close, textarea);
      };
    }
    return { el, close, textarea };
  };

  const openYamlEditor = async () => {
    if (!(await ensureReady(true))) return;
    const yamlText = await readConfigText().catch((error) => {
      createToast(error.message || '读取 YAML 失败', 'red');
      return null;
    });
    if (yamlText == null) return;

    showTextDialog({
      title: '编辑 YAML',
      content: yamlText,
      saveText: '保存并应用',
      onSave: async (value, close) => {
        if (!value.trim()) {
          createToast('YAML 不能为空', 'red');
          return;
        }
        createToast('正在保存配置...', 'green');
        if (await saveConfigText(value)) {
          close();
        }
      },
    });
  };

  const getProviderFlowLine = (yamlText, providerName) => {
    const match = String(yamlText || '').match(
      new RegExp(`^\\s*${escapeRegExp(providerName)}:\\s*\\{([^\\n]*)\\}\\s*$`, 'm'),
    );
    return match ? match[1] : '';
  };

  const extractProviderUrl = (yamlText, providerName, fallback = '') => {
    const line = getProviderFlowLine(yamlText, providerName);
    if (!line) return fallback;
    const match = line.match(/url:\s*(?:"([^"]*)"|([^,}]+))/);
    return String(match?.[1] || match?.[2] || fallback).trim();
  };

  const getProviderItemsFromYaml = (yamlText = '') =>
    getDefaultProviderItems().map((item) => ({
      ...item,
      url: extractProviderUrl(yamlText, item.name, item.url),
    }));

  const buildProviderSection = (items) => {
    const lines = [];
    PROVIDER_GROUPS.forEach((group, groupIndex) => {
      if (groupIndex > 0) lines.push('');
      if (group.key == 'front') {
        lines.push('  # --- 1. 前置订阅（保持纯净，供链式前置拨号使用） ---');
      }
      if (group.key == 'normal') {
        lines.push('  # --- 2. 普通订阅（不注入 dialer-proxy，供非链式直连使用） ---');
      }
      if (group.key == 'land') {
        lines.push('  # --- 3. 落地订阅（强制覆写 dialer-proxy，让流量回头找前置） ---');
      }

      items
        .filter((item) => item.groupKey == group.key)
        .sort((a, b) => a.slot - b.slot)
        .forEach((item) => {
          const parts = [
            'type: http',
            `url: "${escapeYamlString(item.url)}"`,
            `path: ${item.path}`,
            'interval: 3600',
            'health-check: {enable: true, url: "https://www.gstatic.com/generate_204", interval: 300, lazy: true}',
          ];
          if (item.overrideDialerProxy) {
            parts.push(`override: {dialer-proxy: "${escapeYamlString(item.overrideDialerProxy)}"}`);
          }
          lines.push(`  ${item.name}: {${parts.join(', ')}}`);
        });
    });
    return lines.join('\n');
  };

  const replaceProviderSection = (yamlText, items) => {
    const lines = String(yamlText || '').replaceAll('\r', '').split('\n');
    const startIndex = lines.findIndex((line) => line.trim() == 'proxy-providers:');
    if (startIndex < 0) {
      throw new Error('当前 YAML 里没有 proxy-providers 段');
    }
    let endIndex = lines.length;
    for (let i = startIndex + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^\S/.test(line) && !line.trim().startsWith('#')) {
        endIndex = i;
        break;
      }
    }
    return [
      ...lines.slice(0, startIndex + 1),
      ...buildProviderSection(items).split('\n'),
      ...lines.slice(endIndex),
    ].join('\n');
  };

  const openProviderEditor = async () => {
    if (!(await ensureReady(true))) return;
    const yamlText = await readConfigText().catch((error) => {
      createToast(error.message || '读取 config.yaml 失败', 'red');
      return null;
    });
    if (yamlText == null) return;

    const items = getProviderItemsFromYaml(yamlText);
    const closeId = randomId('close');
    const saveId = randomId('save');
    const resetId = randomId('reset');
    const boxId = randomId('box');

    const { el, close } = createFixedToast(
      randomId('provider'),
      `
        <div style="pointer-events:all;width:90vw;max-width:1100px">
          <div class="title" style="margin:0">编辑 Provider</div>
          <div id="${boxId}" style="margin:10px 0;max-height:65vh;overflow:auto;padding-right:6px"></div>
          <div style="text-align:right">
            <button id="${resetId}" style="font-size:.64rem">恢复参考默认值</button>
            <button id="${saveId}" style="font-size:.64rem">保存并应用</button>
            <button id="${closeId}" style="font-size:.64rem">关闭</button>
          </div>
        </div>
      `,
    );

    const box = el.querySelector(`#${boxId}`);

    const render = (currentItems) => {
      box.innerHTML = PROVIDER_GROUPS.map((group) => {
        const groupItems = currentItems
          .filter((item) => item.groupKey == group.key)
          .sort((a, b) => a.slot - b.slot);
        return `
          <div style="margin-bottom:14px;padding:12px;border-radius:10px;background:#00000022">
            <div style="font-size:.72rem;font-weight:700;margin-bottom:4px">${escapeHtml(group.title)}</div>
            <div style="font-size:.58rem;opacity:.8;margin-bottom:10px">${escapeHtml(group.note)}</div>
            ${groupItems
              .map(
                (item) => `
                  <label style="display:block;margin-bottom:8px">
                    <div style="font-size:.58rem;margin-bottom:3px">${escapeHtml(item.name)}</div>
                    <input
                      data-name="${escapeHtml(item.name)}"
                      type="text"
                      value="${escapeHtml(item.url)}"
                      placeholder="请输入订阅 URL"
                      style="width:100%;padding:10px;border:1px solid #ccc;border-radius:6px;outline:none"
                    />
                  </label>
                `,
              )
              .join('')}
          </div>
        `;
      }).join('');
    };

    render(items);

    el.querySelector(`#${resetId}`).onclick = () => {
      render(getDefaultProviderItems());
      createToast('已恢复到参考默认值', 'green');
    };

    el.querySelector(`#${closeId}`).onclick = () => close();

    el.querySelector(`#${saveId}`).onclick = async () => {
      const nextItems = getDefaultProviderItems().map((item) => {
        const input = box.querySelector(`[data-name="${item.name}"]`);
        const nextUrl = String(input?.value || '').trim();
        return {
          ...item,
          url: nextUrl || item.url,
        };
      });

      try {
        const nextYaml = replaceProviderSection(yamlText, nextItems);
        createToast('正在写入 provider 配置...', 'green');
        if (await saveConfigText(nextYaml)) {
          close();
        }
      } catch (error) {
        createToast(error.message || '写入 provider 失败', 'red');
      }
    };
  };

  const openLogViewer = async () => {
    if (!(await ensureReady(true))) return;
    const logText = await readLogText().catch((error) => {
      createToast(error.message || '读取日志失败', 'red');
      return null;
    });
    if (logText == null) return;

    showTextDialog({
      title: '猫猫日志 (tail 200)',
      content: logText,
      saveText: '',
      onSave: null,
      extraButtons: [
        {
          id: randomId('refresh'),
          text: '刷新',
          onClick: async (textarea) => {
            const text = await readLogText().catch(() => '');
            textarea.value = text || '';
            createToast('日志已刷新');
          },
        },
      ],
    });
  };

  const clearProviderCache = async () => {
    if (!(await ensureReady(true))) return;

    const targets = getProviderCacheTargets();
    createToast('正在清理 Provider 缓存...', 'green');
    const res = await shell(
      `
        for file in ${targets.map((path) => `"${escapeYamlString(path)}"`).join(' ')}; do
          rm -f "$file" "$file.etag" "$file.headers" "$file.header" "$file.meta" "$file.hash"
        done
      `,
      30 * 1000,
    );

    if (!res.success) {
      createToast('清理 Provider 缓存失败', 'red');
      return;
    }

    const running = await checkRunning();
    createToast(
      running ? '缓存已清理，正在重启并重新拉取...' : '缓存已清理，正在启动并重新拉取...',
      'green',
    );
    if (running) {
      await restartCore();
    } else {
      await startCore();
    }
  };

  const installCore = async () => {
    if (!(await ensureReady(false))) return;
    if (await checkInstalled()) {
      createToast('已经安装过了', 'red');
      return;
    }
    createToast('开始下载安装猫猫...', 'green');
    const res = await shell(
      `
        set -e
        rm -f /data/kano_clash.zip
        cd /data/
        mkdir -p clash
        /data/data/com.minikano.f50_sms/files/curl -L "${DOWNLOAD_URL}" -o /data/kano_clash.zip
        unzip -o /data/kano_clash.zip -d /data/clash/
        chmod 777 -Rf /data/clash
        grep -qxF '${CLASH_ROOT}/Scripts/Clash.Service start' ${BOOT_SCRIPT} || echo '${CLASH_ROOT}/Scripts/Clash.Service start' >> ${BOOT_SCRIPT}
        grep -qxF 'inotifyd ${CLASH_ROOT}/Scripts/Clash.Inotify "${CLASH_ROOT}/Clash" >> /dev/null &' ${BOOT_SCRIPT} || echo 'inotifyd ${CLASH_ROOT}/Scripts/Clash.Inotify "${CLASH_ROOT}/Clash" >> /dev/null &' >> ${BOOT_SCRIPT}
        ${CLASH_ROOT}/Scripts/Clash.Service start
      `,
      10 * 60 * 1000,
    );
    if (!res.success) {
      createToast('安装失败', 'red');
      return;
    }
    createToast('安装并启动完成', 'green');
    await refreshStatus();
  };

  const startCore = async () => {
    if (!(await ensureReady(true))) return;
    createToast('正在启动...', 'green');
    const res = await shell(`
      ${CLASH_ROOT}/Scripts/Clash.Service start
    `);
    if (!res.success) {
      createToast('启动失败', 'red');
      return;
    }
    createToast('启动完成', 'green');
    await refreshStatus();
  };

  const stopCore = async () => {
    if (!(await ensureReady(true))) return;
    createToast('正在停止...', 'green');
    const res = await shell(`
      ${CLASH_ROOT}/Scripts/Clash.Service stop
      sleep 1
    `);
    if (!res.success) {
      createToast('停止失败', 'red');
      return;
    }
    createToast('已停止', 'green');
    await refreshStatus();
  };

  const restartCore = async () => {
    if (!(await ensureReady(true))) return;
    createToast('正在重启...', 'green');
    const res = await shell(
      `
        ${CLASH_ROOT}/Scripts/Clash.Service stop >/dev/null 2>&1 || true
        sleep 1
        ${CLASH_ROOT}/Scripts/Clash.Service start
      `,
      100 * 1000,
    );
    if (!res.success) {
      createToast('重启失败', 'red');
      return;
    }
    createToast('重启完成', 'green');
    await refreshStatus();
  };

  const uploadInput = document.createElement('input');
  uploadInput.type = 'file';
  uploadInput.accept = '.yaml,.yml,text/plain';
  uploadInput.style.display = 'none';
  uploadInput.onchange = async (e) => {
    const file = e?.target?.files?.[0];
    if (!file) return;
    if (!(await ensureReady(true))) {
      uploadInput.value = '';
      return;
    }
    if (file.size > 1024 * 1024) {
      createToast('YAML 文件不能超过 1MB', 'red');
      uploadInput.value = '';
      return;
    }
    await applyUploadedConfig(file);
    uploadInput.value = '';
  };

  const createButton = (text, onClick) => {
    const btn = document.createElement('button');
    btn.classList.add('btn');
    btn.textContent = text;
    btn.onclick = onClick;
    return btn;
  };

  (async () => {
    while (!document.querySelector('.functions-container') || !UFI_DATA?.lan_ipaddr) {
      await wait(120);
    }

    const container = document.querySelector('.functions-container');
    container.insertAdjacentHTML(
      'afterend',
      `
        <div id="INFO_KANO_MM2" style="width:100%;margin-top:10px">
          <div class="title" style="margin:6px 0">
            <strong id="running_mm2">猫猫</strong>
            <div style="display:inline-flex;gap:8px;align-items:center" id="mm2_title_actions">
              <div style="display:inline-block" id="collapse_mm2_btn"></div>
              <div style="display:inline-flex" id="mm2_title_action_box"></div>
            </div>
          </div>
          <div class="collapse" id="collapse_mm2" data-name="close" style="height:0;overflow:hidden">
            <div class="collapse_box">
              <div id="mm2_action_box" style="margin-bottom:10px;display:flex;gap:10px;flex-wrap:wrap"></div>
            </div>
          </div>
        </div>
      `,
    );

    runningTitle = document.querySelector('#running_mm2');

    const openPanelBtn = createButton('打开面板', () => {
      const a = document.createElement('a');
      a.href = `${panelUrl()}?t=` + Date.now();
      a.target = '_blank';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
    const titleActionBox = document.querySelector('#mm2_title_action_box');
    titleActionBox.appendChild(openPanelBtn);

    const installBtn = createButton('安装', installCore);
    startBtn = createButton('启动', startCore);
    const stopBtn = createButton('停止', stopCore);
    restartBtn = createButton('重启', restartCore);
    const uploadBtn = createButton('上传配置', async () => {
      if (!(await ensureReady(true))) return;
      uploadInput.click();
    });
    const editYamlBtn = createButton('编辑 YAML', openYamlEditor);
    const editProviderBtn = createButton('编辑 Provider', openProviderEditor);
    const clearProviderCacheBtn = createButton('清理 Provider 缓存', clearProviderCache);
    const showLogBtn = createButton('查看日志', openLogViewer);

    bootBtn = createButton('开机自启', async () => {
      if (!(await ensureReady(true))) return;
      const enabled = await checkBootEnabled();
      if (enabled) {
        await shell(`
          sed -i '/Clash.Service/d' ${BOOT_SCRIPT}
          sed -i '/Clash.Inotify/d' ${BOOT_SCRIPT}
        `);
        bootBtn.style.background = '';
        createToast('已关闭开机自启', 'green');
      } else {
        await shell(`
          grep -qxF '${CLASH_ROOT}/Scripts/Clash.Service start' ${BOOT_SCRIPT} || echo '${CLASH_ROOT}/Scripts/Clash.Service start' >> ${BOOT_SCRIPT}
          grep -qxF 'inotifyd ${CLASH_ROOT}/Scripts/Clash.Inotify "${CLASH_ROOT}/Clash" >> /dev/null &' ${BOOT_SCRIPT} || echo 'inotifyd ${CLASH_ROOT}/Scripts/Clash.Inotify "${CLASH_ROOT}/Clash" >> /dev/null &' >> ${BOOT_SCRIPT}
        `);
        bootBtn.style.background = 'var(--dark-btn-color-active)';
        createToast('已开启开机自启', 'green');
      }
    });

    const actionBox = document.querySelector('#mm2_action_box');
    actionBox.appendChild(uploadInput);
    actionBox.appendChild(editYamlBtn);
    actionBox.appendChild(editProviderBtn);
    actionBox.appendChild(clearProviderCacheBtn);
    actionBox.appendChild(uploadBtn);
    actionBox.appendChild(installBtn);
    actionBox.appendChild(startBtn);
    actionBox.appendChild(stopBtn);
    actionBox.appendChild(restartBtn);
    actionBox.appendChild(bootBtn);
    actionBox.appendChild(showLogBtn);

    collapseGen('#collapse_mm2_btn', '#collapse_mm2', '#collapse_mm2', async (state) => {
      await refreshStatus();
    });

    await refreshStatus();
  })();
})();
//</script>
