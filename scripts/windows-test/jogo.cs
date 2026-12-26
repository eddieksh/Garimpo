// Stands in for the game in testar.mjs: a window with its title, from a program with its name. It copies an item at
// Ctrl + C, and shows names on the ground while Alt is held. Nothing of the real game is in it.
// The keys 1, 2… show a picture instead, 0 none: the currency exchange, as a player pictured it.
// PathOfExile.exe <file of the item's text> [<picture> ...]
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

class Game : Form {
    readonly string item;
    readonly Image[] pictures;
    Image picture;
    bool names;
    static readonly string[] Ground = { "Divine Orb", "Chaos Orb", "Simulacrum", "Heavy Belt" };
    /** The last is in the uniques' colour and has its base for a name: nobody identified it. */
    static Color ColorOf(int i) { return i == Ground.Length - 1 ? Color.FromArgb(175, 96, 37) : Color.FromArgb(230, 220, 190); }
    Game(string item, Image[] pictures) {
        this.item = item;
        this.pictures = pictures;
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
    protected override void OnKeyDown(KeyEventArgs e) {
        int which = e.KeyCode - Keys.D0;
        if (which >= 0 && which <= pictures.Length) { picture = which == 0 ? null : pictures[which - 1]; Refresh(); }
        if (e.KeyCode == Keys.Menu) { names = true; Refresh(); e.Handled = true; }
    }
    protected override void OnKeyUp(KeyEventArgs e) { if (e.KeyCode == Keys.Menu) { names = false; Refresh(); e.Handled = true; } }
    protected override void OnPaint(PaintEventArgs e) {
        if (picture != null) { e.Graphics.DrawImage(picture, new Rectangle(10, 160, picture.Width, picture.Height)); return; }
        if (!names) return;
        using (var font = new Font("Georgia", 15)) {
            for (int i = 0; i < Ground.Length; i++) {
                var at = new Rectangle(260 + 60 * i, 220 + 90 * i, 210, 34);
                e.Graphics.FillRectangle(Brushes.Black, at);
                TextRenderer.DrawText(e.Graphics, Ground[i], font, at, ColorOf(i), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            }
        }
    }
    [STAThread]
    static void Main(string[] about) {
        var pictures = new Image[about.Length - 1];
        for (int i = 0; i < pictures.Length; i++) pictures[i] = Image.FromFile(about[i + 1]);
        Application.Run(new Game(File.ReadAllText(about[0]).Replace("\r\n", "\n").Replace("\n", "\r\n"), pictures));
    }
}
