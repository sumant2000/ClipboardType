// Advanced clipboard automation for remote desktop support
// This module provides enhanced clipboard operations with keystroke simulation

const { clipboard } = require('electron');
const { exec } = require('child_process');

class ClipboardType {
  constructor() {
    this.isEnabled = true;
    this.typingSpeed = 50; // milliseconds between keystrokes
  }

  // Get current clipboard text content
  getClipboardText() {
    try {
      return clipboard.readText();
    } catch (error) {
      console.error('Error reading clipboard:', error);
      return '';
    }
  }

  // Type text with simulated keystrokes (works across remote desktop)
  async typeText(text, speed = this.typingSpeed) {
    if (!text || !this.isEnabled) return false;

    try {
      // Save original clipboard content
      const originalClipboard = clipboard.readText();
      
      // Small delay before starting to type
      await this.delay(100);
      
      // Type character by character for human-like behavior
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        
        // Handle special characters with key codes
        if (char === '\n') {
          await this.executeAppleScript('tell application "System Events" to key code 36');
        } else if (char === '\t') {
          await this.executeAppleScript('tell application "System Events" to key code 48');
        } else {
          // Use improved character typing for all other characters including spaces
          await this.typeCharacterReliably(char);
        }
        
        // Add delay between characters for human-like typing
        await this.delay(speed + Math.random() * 50);
      }
      
      // Restore original clipboard content
      if (originalClipboard) {
        clipboard.writeText(originalClipboard);
      }
      
      return true;
    } catch (error) {
      console.error('Error typing text:', error);
      return false;
    }
  }

  // Type a single character reliably using clipboard method with proper timing
  async typeCharacterReliably(char) {
    return new Promise((resolve) => {
      // Save current clipboard
      const currentClip = clipboard.readText();
      
      // Set character to clipboard
      clipboard.writeText(char);
      
      // Wait for clipboard to update, then paste
      setTimeout(() => {
        this.executeAppleScript('tell application "System Events" to keystroke "v" using command down')
          .then(() => {
            // Wait a bit more then restore clipboard
            setTimeout(() => {
              if (currentClip) {
                clipboard.writeText(currentClip);
              }
              resolve();
            }, 50);
          })
          .catch((error) => {
            console.error('Error pasting character:', char, error);
            resolve();
          });
      }, 30);
    });
  }

  // Execute AppleScript command
  executeAppleScript(script) {
    return new Promise((resolve, reject) => {
      exec(`osascript -e '${script}'`, (error, stdout, stderr) => {
        if (error) {
          console.error('AppleScript error:', error);
          reject(error);
        } else {
          resolve(stdout);
        }
      });
    });
  }

  // Type current clipboard content
  async typeClipboardContent() {
    const text = this.getClipboardText();
    if (text) {
      console.log(`Typing clipboard content: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`);
      return await this.typeText(text);
    }
    return false;
  }

  // Enable/disable the typing functionality
  setEnabled(enabled) {
    this.isEnabled = enabled;
    console.log(`ClipboardType ${enabled ? 'enabled' : 'disabled'}`);
  }

  // Set typing speed (milliseconds between keystrokes)
  setTypingSpeed(speed) {
    this.typingSpeed = Math.max(10, speed); // Minimum 10ms
  }

  // Utility function for delays
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Get status information
  getStatus() {
    return {
      enabled: this.isEnabled,
      typingSpeed: this.typingSpeed,
      clipboardHasText: !!this.getClipboardText()
    };
  }
}

module.exports = ClipboardType;
