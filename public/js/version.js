(() => {
  async function showVersion() {
    const badge = document.getElementById('build-version');
    if (!badge) return;
    try {
      const response = await fetch('/version.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Version request failed');
      const metadata = await response.json();
      if (!metadata || typeof metadata.version !== 'string' || !metadata.version.trim()
          || typeof metadata.revision !== 'string' || typeof metadata.built_at !== 'string') {
        throw new Error('Invalid build metadata');
      }
      const { version, revision, built_at: builtAt } = metadata;
      badge.textContent = `版本 ${version}${revision ? ` · ${revision.slice(0, 7)}` : ''}`;
      badge.title = `当前运行构建\n完整提交：${revision || '未提供（本地构建）'}\n构建时间（UTC）：${builtAt || '未提供（本地构建）'}`;
    } catch {
      badge.textContent = '版本信息暂不可用';
      badge.title = '当前运行构建的版本信息读取失败';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showVersion, { once: true });
  } else {
    showVersion();
  }
})();
