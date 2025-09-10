const { app, BrowserWindow, globalShortcut, clipboard, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { exec } = require('child_process');

let mainWindow;
let tray;
let isEnabled = true;

function createWindow() {
  // Create a hidden main window
  mainWindow = new BrowserWindow({
    width: 300,
    height: 200,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

function createTray() {
  // Create tray icon - skip icon for now since we don't have a real icon file
  tray = new Tray(nativeImage.createEmpty());
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'ClipboardType',
      type: 'normal',
      enabled: false
    },
    { type: 'separator' },
    {
      label: isEnabled ? 'Disable' : 'Enable',
      type: 'normal',
      click: toggleEnabled
    },
    {
      label: 'Show Window',
      type: 'normal',
      click: () => {
        mainWindow.show();
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      type: 'normal',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
  tray.setToolTip('ClipboardType - Option+Click to type clipboard');
}

function toggleEnabled() {
  isEnabled = !isEnabled;
  updateTrayMenu();
  console.log(`ClipboardType ${isEnabled ? 'enabled' : 'disabled'}`);
}

function updateTrayMenu() {
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'ClipboardType',
      type: 'normal',
      enabled: false
    },
    { type: 'separator' },
    {
      label: isEnabled ? 'Disable' : 'Enable',
      type: 'normal',
      click: toggleEnabled
    },
    {
      label: 'Show Window',
      type: 'normal',
      click: () => {
        mainWindow.show();
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      type: 'normal',
      click: () => {
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(contextMenu);
}

function typeClipboardContent() {
  if (!isEnabled) return;

  try {
    const clipboardText = clipboard.readText();
    
    if (clipboardText && clipboardText.trim()) {
      console.log('Typing clipboard content:', clipboardText.substring(0, 50) + '...');
      
      // Small delay to ensure the click event is processed
      setTimeout(async () => {
        try {
          await typeTextCharByChar(clipboardText);
        } catch (error) {
          console.error('Error typing text:', error);
        }
      }, 100);
    } else {
      console.log('No text content in clipboard');
    }
  } catch (error) {
    console.error('Error typing clipboard content:', error);
  }
}

function getReceiverUrlFromConfig() {
  try {
    const fs = require('fs');
    const cfgPath = path.join(__dirname, '..', 'config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      return cfg.receiverUrl || null;
    }
  } catch (_) {}
  return null;
}

async function sendToReceiver(url, text) {
  return new Promise((resolve, reject) => {
    try {
      const payload = JSON.stringify({ text });
      const curl = `curl -sS -X POST -H 'Content-Type: application/json' --data ${JSON.stringify(payload)} ${JSON.stringify(url)}`;
      exec(curl, (err, stdout, stderr) => {
        if (err) {
          console.error('Send to receiver failed:', stderr || err.message);
          return reject(err);
        }
        console.log('Sent to receiver:', url);
        resolve();
      });
    } catch (e) {
      reject(e);
    }
  });
}

async function typeTextCharByChar(text) {
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  // Prefer Swift CGEvent helper if available (lower-level events work better through Parsec/remote apps)
  const swiftHelper = path.join(__dirname, '..', 'bin', 'KeySender');
  try {
    await new Promise((resolve, reject) => {
      exec(`"${swiftHelper}" ${JSON.stringify(text)}`, { timeout: 120000 }, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
    return; // Done via Swift helper
  } catch (e) {
    console.warn('Swift KeySender unavailable or failed, falling back to AppleScript keystrokes:', e.message);
  }

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    console.log(`Typing character ${i + 1}/${text.length}: "${char}" (code: ${char.charCodeAt(0)})`);
    
    // Use key codes for all characters - most reliable method
    if (char === '\n') {
      // Return key
      await executeKeyCode(36);
    } else if (char === '\t') {
      // Tab key
      await executeKeyCode(48);
    } else if (char === ' ') {
      // Space key
      await executeKeyCode(49);
    } else {
      // For all other characters, use the key code mapping
      await typeCharacterByKeyCode(char);
    }
    
    // Human-like typing delay
    const typingDelay = Math.random() * 100 + 50;
    await delay(typingDelay);
  }
}

async function executeKeyCode(keyCode) {
  return new Promise((resolve) => {
    exec(`osascript -e 'tell application "System Events" to key code ${keyCode}'`, (error) => {
      if (error) console.error('Error executing key code:', keyCode, error.message);
      resolve();
    });
  });
}

async function typeCharacterByKeyCode(char) {
  return new Promise((resolve) => {
    const charCode = char.charCodeAt(0);
    
    // Get the exact key code command for this character
    let keyCodeScript = getKeyCodeForCharacter(char);
    
    if (keyCodeScript) {
      console.log(`Typing "${char}" with key code: ${keyCodeScript}`);
      exec(`osascript -e '${keyCodeScript}'`, (error) => {
        if (error) {
          console.error('Error typing character with key code:', char, error.message);
          // Fallback to basic keystroke
          fallbackKeystroke(char, resolve);
        } else {
          resolve();
        }
      });
    } else {
      // Use basic keystroke for unmapped characters
      console.log(`Using basic keystroke for "${char}"`);
      fallbackKeystroke(char, resolve);
    }
  });
}

function fallbackKeystroke(char, resolve) {
  // Simple keystroke fallback with proper escaping
  let escapedChar = char;
  if (char === '"') {
    escapedChar = '\\"';
  } else if (char === "'") {
    escapedChar = "\\'";
  } else if (char === '\\') {
    escapedChar = '\\\\';
  }
  
  exec(`osascript -e 'tell application "System Events" to keystroke "${escapedChar}"'`, (error) => {
    if (error) console.error('Fallback failed for:', char, error.message);
    resolve();
  });
}

function getKeyCodeForCharacter(char) {
  // Comprehensive key code mappings for macOS US keyboard
  const keyMap = {
    // Letters (lowercase)
    'a': 'tell application "System Events" to key code 0',
    'b': 'tell application "System Events" to key code 11', 
    'c': 'tell application "System Events" to key code 8',
    'd': 'tell application "System Events" to key code 2',
    'e': 'tell application "System Events" to key code 14',
    'f': 'tell application "System Events" to key code 3',
    'g': 'tell application "System Events" to key code 5',
    'h': 'tell application "System Events" to key code 4',
    'i': 'tell application "System Events" to key code 34',
    'j': 'tell application "System Events" to key code 38',
    'k': 'tell application "System Events" to key code 40',
    'l': 'tell application "System Events" to key code 37',
    'm': 'tell application "System Events" to key code 46',
    'n': 'tell application "System Events" to key code 45',
    'o': 'tell application "System Events" to key code 31',
    'p': 'tell application "System Events" to key code 35',
    'q': 'tell application "System Events" to key code 12',
    'r': 'tell application "System Events" to key code 15',
    's': 'tell application "System Events" to key code 1',
    't': 'tell application "System Events" to key code 17',
    'u': 'tell application "System Events" to key code 32',
    'v': 'tell application "System Events" to key code 9',
    'w': 'tell application "System Events" to key code 13',
    'x': 'tell application "System Events" to key code 7',
    'y': 'tell application "System Events" to key code 16',
    'z': 'tell application "System Events" to key code 6',
    
    // Numbers
    '0': 'tell application "System Events" to key code 29',
    '1': 'tell application "System Events" to key code 18',
    '2': 'tell application "System Events" to key code 19',
    '3': 'tell application "System Events" to key code 20',
    '4': 'tell application "System Events" to key code 21',
    '5': 'tell application "System Events" to key code 23',
    '6': 'tell application "System Events" to key code 22',
    '7': 'tell application "System Events" to key code 26',
    '8': 'tell application "System Events" to key code 28',
    '9': 'tell application "System Events" to key code 25',
    
    // Basic punctuation
    '.': 'tell application "System Events" to key code 47',
    ',': 'tell application "System Events" to key code 43',
    ';': 'tell application "System Events" to key code 41',
    '=': 'tell application "System Events" to key code 24',
    '-': 'tell application "System Events" to key code 27',
    '/': 'tell application "System Events" to key code 44',
    '`': 'tell application "System Events" to key code 50',
    "'": 'tell application "System Events" to key code 39',
    '\\': 'tell application "System Events" to key code 42',
    '[': 'tell application "System Events" to key code 33',
    ']': 'tell application "System Events" to key code 30',
    
    // Characters that need Shift
  '!': 'tell application "System Events" to key code 18 using {shift down}', // Shift+1
  '@': 'tell application "System Events" to key code 19 using {shift down}', // Shift+2
  '#': 'tell application "System Events" to key code 20 using {shift down}', // Shift+3
  '$': 'tell application "System Events" to key code 21 using {shift down}', // Shift+4
  '%': 'tell application "System Events" to key code 23 using {shift down}', // Shift+5
  '^': 'tell application "System Events" to key code 22 using {shift down}', // Shift+6
  '&': 'tell application "System Events" to key code 26 using {shift down}', // Shift+7
  '*': 'tell application "System Events" to key code 28 using {shift down}', // Shift+8
  '(': 'tell application "System Events" to key code 25 using {shift down}', // Shift+9
  ')': 'tell application "System Events" to key code 29 using {shift down}', // Shift+0
  '_': 'tell application "System Events" to key code 27 using {shift down}', // Shift+-
  '+': 'tell application "System Events" to key code 24 using {shift down}', // Shift+=
  '{': 'tell application "System Events" to key code 33 using {shift down}', // Shift+[
  '}': 'tell application "System Events" to key code 30 using {shift down}', // Shift+]
  '|': 'tell application "System Events" to key code 42 using {shift down}', // Shift+\
  ':': 'tell application "System Events" to key code 41 using {shift down}', // Shift+;
  '"': 'tell application "System Events" to key code 39 using {shift down}', // Shift+'
  '<': 'tell application "System Events" to key code 43 using {shift down}', // Shift+,
  '>': 'tell application "System Events" to key code 47 using {shift down}', // Shift+.
  '?': 'tell application "System Events" to key code 44 using {shift down}', // Shift+/
  '~': 'tell application "System Events" to key code 50 using {shift down}', // Shift+`
  };
  
  // Handle uppercase letters
  if (char >= 'A' && char <= 'Z') {
    const lowerChar = char.toLowerCase();
    const baseScript = keyMap[lowerChar];
    if (baseScript) {
      return baseScript + ' using {shift down}';
    }
  }
  
  return keyMap[char] || null;
}

app.whenReady().then(() => {
  createWindow();
  createTray();

  // Register global shortcut for Option+Click
  // Note: We'll use a keyboard shortcut as a workaround since Option+Click is complex
  globalShortcut.register('Alt+Shift+V', () => {
    typeClipboardContent();
  });

  console.log('ClipboardType is ready!');
  console.log('Use Alt+Shift+V to type clipboard content with human-like speed');
  console.log('Comprehensive fix: All characters properly mapped including (), {}, <>, "", uppercase');
  console.log('Enhanced debug: Shows key code commands for each character');
});

app.on('window-all-closed', () => {
  // Keep app running even when all windows are closed
  // Don't quit on macOS
});

app.on('will-quit', () => {
  // Unregister all shortcuts
  globalShortcut.unregisterAll();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
