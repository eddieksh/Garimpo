// The titles of the windows on the screen, one a line, as Windows sees them; the one in front has a * before it. For testar.mjs.
using System;
using System.Runtime.InteropServices;
using System.Text;

class Windows {
    delegate bool Each(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder title, int size);
    static void Main() {
        EnumWindows((window, extra) => {
            var title = new StringBuilder(200);
            if (IsWindowVisible(window) && GetWindowText(window, title, 200) > 0) Console.WriteLine((window == GetForegroundWindow() ? "*" : "") + title);
            return true;
        }, IntPtr.Zero);
    }
}
