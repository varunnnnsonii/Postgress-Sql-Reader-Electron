const { app, BrowserWindow } = require('electron');
const path = require('path');
const { startServer, stopServer, PORT } = require('./server');

let mainWindow;
let serverStarted = false;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, 'assets', 'icon.ico')
  });

  // Start the Express server and wait for it to be ready
  if (!serverStarted) {
    try {
      await startServer();
      serverStarted = true;
      // Load the server URL once it's ready
      mainWindow.loadURL(`http://localhost:${PORT}`);
    } catch (err) {
      console.error('Failed to start server:', err);
      mainWindow.loadFile('index.html');
      // Show error to user (only if index.html is loaded)
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow.webContents.executeJavaScript(`
          const statusEl = document.getElementById('status');
          if (statusEl) {
            statusEl.textContent = 'Error: Failed to start server. ${err.message.replace(/'/g, "\\'")}';
          }
        `).catch(() => {}); // Ignore if element doesn't exist
      });
    }
  } else {
    mainWindow.loadURL(`http://localhost:${PORT}`);
  }

  // Open devtools while developing (uncomment if needed):
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', async () => {
  // Stop the server when all windows are closed
  await stopServer();
  // standard Windows behaviour
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Handle app termination
app.on('before-quit', async () => {
  await stopServer();
});
