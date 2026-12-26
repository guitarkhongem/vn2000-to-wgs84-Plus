<# :
@echo off
rem Lien ket MicroStation V8i voi ung dung VN2000 - WGS84 (https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/)
rem Bam dup de chay. Chi doc toa do diem vua bam trong ban ve, khong sua ban ve, khong gui du lieu len mang.
set "LK=%~f0"
start "" powershell -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -Command "iex ([IO.File]::ReadAllText($env:LK,[Text.Encoding]::UTF8))"
exit /b
#>
# LIÊN KẾT MICROSTATION — chương trình trung gian giữa MicroStation V8i và ứng dụng VN2000 ⇄ WGS84.
#  · Đọc qua COM (MicroStationDGN.Application) điểm bấm sau cùng tcb->lstpnt (đơn vị UOR, đã bắt dính nếu có), số UOR / mét
#    và gốc toạ độ (GlobalOrigin) của bản vẽ → Đông, Bắc = (UOR − gốc) / (UOR mỗi mét). Không ghi gì vào bản vẽ.
#  · Mở cổng http://127.0.0.1:8792 CHỈ trên máy này; chỉ trả lời trang https://guitarkhongem.github.io. Gửi: toạ độ, tên file, giờ.
#  · Việc đổi toạ độ và tra thửa đất do ứng dụng làm (docs/js/microstation.js).
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Drawing; using System.Globalization; using System.IO; using System.Net; using System.Net.Sockets;
using System.Reflection; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;
namespace LK {
  [ComImport, Guid("00020400-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDisp {
    [PreserveSig] int GetTypeInfoCount(out uint n);
    [PreserveSig] int GetTypeInfo(uint i, uint lcid, out IntPtr ti);
    [PreserveSig] int GetIDsOfNames(ref Guid iid, [MarshalAs(UnmanagedType.LPArray, ArraySubType = UnmanagedType.LPWStr)] string[] ten, uint n, uint lcid, [MarshalAs(UnmanagedType.LPArray)] int[] id);
    [PreserveSig] int Invoke(int id, ref Guid iid, uint lcid, ushort co, ref System.Runtime.InteropServices.ComTypes.DISPPARAMS ts, IntPtr kq, IntPtr loi, IntPtr so);
  }
  public static class Com {
    [DllImport("oleaut32.dll")] static extern int VariantClear(IntPtr v);
    public static object Lay(object o, string ten, params object[] ts) { return o.GetType().InvokeMember(ten, BindingFlags.GetProperty | BindingFlags.InvokeMethod, null, o, ts, CultureInfo.InvariantCulture); }
    // thuộc tính kiểu Point3d (VT_RECORD) — gọi IDispatch trực tiếp rồi đọc 3 số thực
    public static double[] Diem3(object o, string ten) {
      IDisp d = (IDisp)o; Guid g = Guid.Empty; int[] id = new int[1]; int h = d.GetIDsOfNames(ref g, new string[] { ten }, 1, 0, id); if (h != 0) Marshal.ThrowExceptionForHR(h);
      IntPtr v = Marshal.AllocCoTaskMem(32); try {
        for (int i = 0; i < 32; i++) Marshal.WriteByte(v, i, 0);
        System.Runtime.InteropServices.ComTypes.DISPPARAMS p = new System.Runtime.InteropServices.ComTypes.DISPPARAMS();
        h = d.Invoke(id[0], ref g, 0, 2, ref p, v, IntPtr.Zero, IntPtr.Zero); if (h != 0) Marshal.ThrowExceptionForHR(h);
        if ((Marshal.ReadInt16(v) & 0xFFF) != 36) throw new Exception("kiểu " + Marshal.ReadInt16(v));
        double[] r = new double[3]; Marshal.Copy(Marshal.ReadIntPtr(v, 8), r, 0, 3); return r;
      } finally { VariantClear(v); Marshal.FreeCoTaskMem(v); }
    }
  }
  public class CT : Form {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    const int CONG = 8792; const string TRANG = "https://guitarkhongem.github.io", UNG_DUNG = TRANG + "/vn2000-to-wgs84-Plus/?microstation";
    static readonly object khoa = new object(); static int n = 0; static string tep = null, loi = "", goc = ""; static double dong, bac; static string luc = ""; static DateTime webLuc = DateTime.MinValue; static bool het = false; static List<string> hang = new List<string>();   // các điểm đã bấm (tối đa 500) để ứng dụng nối đường không sót điểm nào
    static string So(double v) { return v.ToString("0.0###", CultureInfo.InvariantCulture); }
    static string Js(string s) { if (s == null) return "null"; StringBuilder b = new StringBuilder("\""); foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append(' '); else b.Append(c); } return b.Append('"').ToString(); }

    // ---- đọc MicroStation (luồng riêng): khoảng 8 lần / giây khi MicroStation đang ở trước, 1 lần / giây khi không
    static void DocMs() {
      object ms = null; string cu = null, tepCu = null; double[] go = null; double upm = 1; int hong = 0;
      while (!het) {
        int nghi = 1000;
        try {
          if (ms == null) { ms = Marshal.GetActiveObject("MicroStationDGN.Application"); cu = null; tepCu = null; }
          StringBuilder t = new StringBuilder(300); GetWindowText(GetForegroundWindow(), t, 300); if (t.ToString().IndexOf("MicroStation", StringComparison.OrdinalIgnoreCase) >= 0 || t.ToString().IndexOf(".dgn", StringComparison.OrdinalIgnoreCase) >= 0) nghi = 120;
          string x = Convert.ToString(Com.Lay(ms, "GetCExpressionValue", "tcb->lstpnt.x"), CultureInfo.InvariantCulture), y = Convert.ToString(Com.Lay(ms, "GetCExpressionValue", "tcb->lstpnt.y"), CultureInfo.InvariantCulture);
          string f = Path.GetFileName(Convert.ToString(Com.Lay(Com.Lay(ms, "ActiveDesignFile"), "FullName")));
          if (f != tepCu) { go = null; cu = null; tepCu = f; }
          string xy = x + " " + y;
          if (cu == null) { cu = xy; lock (khoa) { tep = f; loi = ""; Monitor.PulseAll(khoa); } }
          else if (xy != cu) {
            object m = Com.Lay(ms, "ActiveModelReference"); upm = Convert.ToDouble(Com.Lay(m, "UORsPerMasterUnit"), CultureInfo.InvariantCulture);
            try { go = Com.Diem3(m, "GlobalOrigin"); goc = ""; } catch (Exception e) { go = new double[3]; goc = "Không đọc được gốc toạ độ của bản vẽ (" + e.Message + ")"; }
            double dx = (double.Parse(x, CultureInfo.InvariantCulture) - go[0]) / upm, dy = (double.Parse(y, CultureInfo.InvariantCulture) - go[1]) / upm;
            cu = xy; lock (khoa) { tep = f; loi = goc; dong = dx; bac = dy; luc = DateTime.Now.ToString("HH:mm:ss"); n++; hang.Add("{\"n\":" + n + ",\"dong\":" + So(dx) + ",\"bac\":" + So(dy) + ",\"luc\":" + Js(luc) + "}"); if (hang.Count > 500) hang.RemoveAt(0); Monitor.PulseAll(khoa); }
          }
          hong = 0;
        } catch (Exception e) {                               // MicroStation đang bận (hộp thoại, lệnh dài) → thử lại; đóng hẳn → chờ mở lại
          Exception g = e; while (g.InnerException != null) g = g.InnerException; int hr = Marshal.GetHRForException(g);
          bool ban = hr == unchecked((int)0x80010001) || hr == unchecked((int)0x8001010A); if (ban) nghi = 300;
          else if (ms == null || ++hong > 2) { ms = null; hong = 0; lock (khoa) { if (tep != null) { tep = null; Monitor.PulseAll(khoa); } loi = hr == unchecked((int)0x800401E3) ? "" : g.Message; } }
        }
        Thread.Sleep(nghi);
      }
    }

    // ---- máy chủ nhỏ 127.0.0.1: GET /diem?sau=N chờ tới 20 giây khi chưa có điểm mới
    static void MayChu(object o) {
      TcpListener l = (TcpListener)o;
      while (!het) { try { TcpClient c = l.AcceptTcpClient(); Thread t = new Thread(TraLoi); t.IsBackground = true; t.Start(c); } catch { if (het) return; Thread.Sleep(100); } }
    }
    static void TraLoi(object o) {
      TcpClient c = (TcpClient)o;
      try {
        c.ReceiveTimeout = 5000; c.SendTimeout = 5000; NetworkStream s = c.GetStream(); byte[] b = new byte[8192]; int k = 0; string h = "";
        while (k < b.Length) { int r = s.Read(b, k, b.Length - k); if (r <= 0) break; k += r; h = Encoding.ASCII.GetString(b, 0, k); if (h.Contains("\r\n\r\n")) break; }
        string[] d = h.Split(new string[] { "\r\n" }, StringSplitOptions.None); string[] q = d[0].Split(' '); string nguon = "", chu = "";
        foreach (string x in d) { if (x.StartsWith("Origin:", StringComparison.OrdinalIgnoreCase)) nguon = x.Substring(7).Trim(); if (x.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) chu = x.Substring(5).Trim(); }
        string ma = "200 OK", than = "";
        if (q.Length < 2 || nguon != TRANG || chu != "127.0.0.1:" + CONG) ma = "403 Forbidden";
        else if (q[0] == "OPTIONS") ma = "204 No Content";
        else if (q[0] == "GET" && q[1].StartsWith("/diem?sau=")) {
          int sau; if (!int.TryParse(q[1].Substring(10), out sau)) sau = -1;
          lock (khoa) {
            webLuc = DateTime.Now; string t0 = tep; DateTime hen = DateTime.Now.AddSeconds(20);
            while (!het && sau == n && tep == t0) { TimeSpan con = hen - DateTime.Now; if (con <= TimeSpan.Zero || !Monitor.Wait(khoa, con)) break; }
            webLuc = DateTime.Now;
            int moi = Math.Min(hang.Count, sau < 0 || sau > n ? 0 : n - sau);
            than = "{\"loai\":\"lk_microstation\",\"pb\":2,\"n\":" + n + ",\"tep\":" + Js(tep) + ",\"loi\":" + Js(loi) + ",\"ds\":[" + string.Join(",", hang.GetRange(hang.Count - moi, moi).ToArray()) + "],\"diem\":" + (n == 0 ? "null" : "{\"dong\":" + So(dong) + ",\"bac\":" + So(bac) + ",\"luc\":" + Js(luc) + "}") + "}";
          }
        } else ma = "404 Not Found";
        byte[] t = Encoding.UTF8.GetBytes(than);
        string dau = "HTTP/1.1 " + ma + "\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + t.Length + "\r\nCache-Control: no-store\r\nConnection: close\r\n" +
          (nguon == TRANG ? "Access-Control-Allow-Origin: " + TRANG + "\r\nVary: Origin\r\nAccess-Control-Allow-Methods: GET\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Allow-Local-Network: true\r\n" : "") + "\r\n";
        byte[] e = Encoding.ASCII.GetBytes(dau); s.Write(e, 0, e.Length); if (t.Length > 0) s.Write(t, 0, t.Length); s.Flush();
      } catch { } finally { c.Close(); }
    }

    // ---- cửa sổ nhỏ
    Label a, w, d2; Button chep;
    CT() {
      Text = "Liên kết MicroStation"; FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; ClientSize = new Size(400, 196); Font = new Font("Segoe UI", 9.5f); StartPosition = FormStartPosition.CenterScreen; BackColor = Color.White;
      a = Dong(12, 22); w = Dong(36, 22); d2 = Dong(64, 58); d2.Font = new Font("Segoe UI", 12f, FontStyle.Bold);
      Button m = Nut("Mở ứng dụng", 12); m.Click += delegate { try { System.Diagnostics.Process.Start(UNG_DUNG); } catch (Exception e) { MessageBox.Show(e.Message, Text); } };
      chep = Nut("Sao chép X Y", 142); chep.Click += delegate { lock (khoa) { if (n > 0) try { Clipboard.SetText(So(bac) + " " + So(dong)); } catch { } } };
      CheckBox noi = new CheckBox(); noi.Text = "Luôn ở trên"; noi.SetBounds(276, 130, 120, 28); noi.CheckedChanged += delegate { TopMost = noi.Checked; }; Controls.Add(noi);
      Label g = Dong(166, 22); g.ForeColor = Color.Gray; g.Font = new Font("Segoe UI", 8.25f); g.Text = "Để cửa sổ này mở khi làm việc (thu nhỏ được). Đóng là ngắt liên kết.";
      System.Windows.Forms.Timer t = new System.Windows.Forms.Timer(); t.Interval = 300; t.Tick += delegate { Ve(); }; t.Start(); Ve();
    }
    Label Dong(int y, int h) { Label l = new Label(); l.SetBounds(12, y, 380, h); l.AutoEllipsis = true; Controls.Add(l); return l; }
    Button Nut(string s, int x) { Button b = new Button(); b.Text = s; b.SetBounds(x, 128, 122, 30); Controls.Add(b); return b; }
    void Ve() {
      lock (khoa) {
        a.Text = tep != null ? "● MicroStation: " + tep : "○ Chưa thấy MicroStation — mở bản vẽ trước" + (loi != "" ? " (" + loi + ")" : ""); a.ForeColor = tep != null ? Color.Green : Color.Firebrick;
        bool co = (DateTime.Now - webLuc).TotalSeconds < 26; w.Text = co ? "● Ứng dụng: đã nối" : "○ Ứng dụng: chưa nối — mở ứng dụng, bật Liên kết MicroStation"; w.ForeColor = co ? Color.Green : Color.Firebrick;
        d2.Text = n == 0 ? "Bấm chuột vào bản vẽ để lấy toạ độ" : "X (Bắc)   " + bac.ToString("0.00", CultureInfo.InvariantCulture) + "\nY (Đông)  " + dong.ToString("0.00", CultureInfo.InvariantCulture); chep.Enabled = n > 0;
      }
    }
    public static void Chay() {
      Application.EnableVisualStyles(); TcpListener l = new TcpListener(IPAddress.Loopback, CONG);
      try { l.Start(); } catch (SocketException) { MessageBox.Show("Liên kết MicroStation đang chạy rồi (xem ở thanh tác vụ).", "Liên kết MicroStation"); return; }
      Thread t = new Thread(MayChu); t.IsBackground = true; t.Start(l); Thread d = new Thread(DocMs); d.IsBackground = true; d.SetApartmentState(ApartmentState.STA); d.Start();
      Application.Run(new CT()); het = true; lock (khoa) { Monitor.PulseAll(khoa); } l.Stop();
    }
  }
}
'@
try { [LK.CT]::Chay() } catch { Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Liên kết MicroStation') }
