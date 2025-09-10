// KeySender.swift
// Build with: swiftc -O -o KeySender KeySender.swift
// Usage: ./KeySender <text>
// Sends text as hardware-like events using CGEvent.
// Requires Accessibility permissions.

import Foundation
import ApplicationServices
import AppKit

func sendChar(_ scalar: UnicodeScalar) {
    guard let source = CGEventSource(stateID: .hidSystemState) else { return }

    // Map UnicodeScalar to keyCode via TIS input source
    // We use UCKeyTranslate for best layout fidelity.
    // For simplicity, handle common ASCII directly; others fallback to paste.

    let char = Character(scalar)
    let s = String(char)

    if s == "\n" {
        CGEvent(keyboardEventSource: source, virtualKey: 36, keyDown: true)?.post(tap: .cghidEventTap)
        CGEvent(keyboardEventSource: source, virtualKey: 36, keyDown: false)?.post(tap: .cghidEventTap)
        return
    }
    if s == "\t" {
        CGEvent(keyboardEventSource: source, virtualKey: 48, keyDown: true)?.post(tap: .cghidEventTap)
        CGEvent(keyboardEventSource: source, virtualKey: 48, keyDown: false)?.post(tap: .cghidEventTap)
        return
    }
    if s == " " {
        CGEvent(keyboardEventSource: source, virtualKey: 49, keyDown: true)?.post(tap: .cghidEventTap)
        CGEvent(keyboardEventSource: source, virtualKey: 49, keyDown: false)?.post(tap: .cghidEventTap)
        return
    }

    // For ASCII letters and digits: use keyboard events with appropriate modifiers
    let ascii = scalar.value
    let isUpper = ("A"..."Z").contains(s)

    let keyMap: [Character: UInt16] = [
        "a": 0, "b": 11, "c": 8, "d": 2, "e": 14, "f": 3, "g": 5, "h": 4, "i": 34, "j": 38, "k": 40, "l": 37, "m": 46, "n": 45, "o": 31, "p": 35, "q": 12, "r": 15, "s": 1, "t": 17, "u": 32, "v": 9, "w": 13, "x": 7, "y": 16, "z": 6,
        "0": 29, "1": 18, "2": 19, "3": 20, "4": 21, "5": 23, "6": 22, "7": 26, "8": 28, "9": 25,
        ",": 43, ".": 47, "/": 44, ";": 41, "'": 39, "[": 33, "]": 30, "\\": 42, "-": 27, "=": 24, "`": 50
    ]

    var ch = char
    var applyShift = false

    if isUpper, let lower = s.lowercased().first {
        ch = lower
        applyShift = true
    }

    if let code = keyMap[ch] {
        if applyShift {
            CGEvent(keyboardEventSource: source, virtualKey: 56, keyDown: true)?.post(tap: .cghidEventTap) // shift down
        }
        CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: true)?.post(tap: .cghidEventTap)
        CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: false)?.post(tap: .cghidEventTap)
        if applyShift {
            CGEvent(keyboardEventSource: source, virtualKey: 56, keyDown: false)?.post(tap: .cghidEventTap) // shift up
        }
        return
    }

    // Symbols requiring shift on US keyboard
    let shifted: [Character: (UInt16, Bool)] = [
        "!": (18, true), "@": (19, true), "#": (20, true), "$": (21, true), "%": (23, true), "^": (22, true), "&": (26, true), "*": (28, true),
        "(": (25, true), ")": (29, true), "_": (27, true), "+": (24, true), "{": (33, true), "}": (30, true), "|": (42, true), ":": (41, true),
        "\"": (39, true), "<": (43, true), ">": (47, true), "?": (44, true), "~": (50, true)
    ]

    if let (code, needShift) = shifted[char] {
        if needShift { CGEvent(keyboardEventSource: source, virtualKey: 56, keyDown: true)?.post(tap: .cghidEventTap) }
        CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: true)?.post(tap: .cghidEventTap)
        CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: false)?.post(tap: .cghidEventTap)
        if needShift { CGEvent(keyboardEventSource: source, virtualKey: 56, keyDown: false)?.post(tap: .cghidEventTap) }
        return
    }

    // Fallback: paste the character
    let pb = NSPasteboard.general
    pb.clearContents()
    pb.setString(String(char), forType: NSPasteboard.PasteboardType.string)
    // Cmd+V
    CGEvent(keyboardEventSource: source, virtualKey: 55, keyDown: true)?.post(tap: .cghidEventTap)
    CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: true)?.post(tap: .cghidEventTap)
    CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: false)?.post(tap: .cghidEventTap)
    CGEvent(keyboardEventSource: source, virtualKey: 55, keyDown: false)?.post(tap: .cghidEventTap)
}

let args = CommandLine.arguments
if args.count < 2 { exit(0) }
let text = args.dropFirst().joined(separator: " ")

for scalar in text.unicodeScalars {
    sendChar(scalar)
    usleep(80000) // 80ms per char
}
