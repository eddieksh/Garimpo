// Stands in for the game in testar.mjs: a window with its title, from a program with its name. It copies an item at
// Ctrl + C, and shows names on the ground while Alt is held. Nothing of the real game is in it.
// PathOfExile.exe <file of the item's text>
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

class Game : Form {
    readonly string item;
    bool names;
    static readonly string[] Ground = { "Divine Orb", "Chaos Orb", "Simulacrum" };
    Game(string item) {
        this.item = item;
        Text = "Path of Exile 2";
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Bounds = Screen.PrimaryScreen.Bounds;
        BackColor = Color.FromArgb(28, 24, 20);
        KeyPreview = DoubleBuffered = true;
    }
    protected override void OnShown(EventArgs e) { base.OnShown(e); Activate(); }
    protected override bool ProcessCmdKey(ref Message m, Keys key) {
        if (key == (Keys.Control | Keys.C)) { Clipboard.SetDataObject(item, true, 10, 20); return true; }
        return base.ProcessCmdKey(ref m, key);
    }
    protected override void OnKeyDown(KeyEventArgs e) { if (e.KeyCode == Keys.Menu) { names = true; Refresh(); e.Handled = true; } }
    protected override void OnKeyUp(KeyEventArgs e) { if (e.KeyCode == Keys.Menu) { names = false; Refresh(); e.Handled = true; } }
    protected override void OnPaint(PaintEventArgs e) {
        if (!names) return;
        using (var font = new Font("Georgia", 15)) {
            for (int i = 0; i < Ground.Length; i++) {
                var at = new Rectangle(260 + 60 * i, 220 + 90 * i, 210, 34);
                e.Graphics.FillRectangle(Brushes.Black, at);
                TextRenderer.DrawText(e.Graphics, Ground[i], font, at, Color.FromArgb(230, 220, 190), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            }
        }
    }
    [STAThread]
    static void Main(string[] about) { Application.Run(new Game(File.ReadAllText(about[0]).Replace("\r\n", "\n").Replace("\n", "\r\n"))); }
}
