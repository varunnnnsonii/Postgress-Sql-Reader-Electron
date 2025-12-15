document.getElementById('status').textContent = `renderer loaded — ping => ${window.electronAPI?.ping?.() ?? 'no bridge'}`;
