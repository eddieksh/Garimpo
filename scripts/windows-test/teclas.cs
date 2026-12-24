// Presses keys as a keyboard would, for testar.mjs: teclas.exe <milliseconds held> <key code> [<key code> ...]
using System;
using System.Runtime.InteropServices;
using System.Threading;

class Keyboard {
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint key, uint kind);
    static void Main(string[] about) {
        var keys = Array.ConvertAll(about, int.Parse);
        for (int i = 1; i < keys.Length; i++) { Move(keys[i], 0); Thread.Sleep(40); }
        Thread.Sleep(keys[0]);
        for (int i = keys.Length - 1; i > 0; i--) { Move(keys[i], 2); Thread.Sleep(40); }
    }
    static void Move(int key, uint flags) { keybd_event((byte)key, (byte)MapVirtualKey((uint)key, 0), flags, UIntPtr.Zero); }
}
