using System.Runtime.InteropServices;

namespace MeshCrowd.Updates;

// A native task dialog with a progress bar, on its own thread. Used by the updater (which has no UI toolkit, so it
// stays small) and by the C# client and Launcher while they download. Needs comctl32 v6 in the app manifest.
public sealed class ProgressWindow : IProgress<double>
{
    private volatile string _text;
    private volatile string _shownText = "";
    private double _fraction = -1;
    private volatile bool _closable;
    private volatile bool _done;
    private volatile bool _failed;
    private bool _marquee;
    private bool _closeEnabled;
    private readonly string _title;
    private readonly Thread _thread;

    public static bool Hungarian => (GetUserDefaultUILanguage() & 0x3ff) == 0x0e;

    // hideable: the user may close the window while the work goes on.
    public ProgressWindow(string title, string text, bool hideable = false)
    {
        _title = title;
        _text = text;
        _closable = hideable;
        _thread = new Thread(Run) { IsBackground = true };
        _thread.SetApartmentState(ApartmentState.STA);
        _thread.Start();
    }

    // A new step; the bar runs without a value until Report is called.
    public void Step(string text) { Volatile.Write(ref _fraction, -1); _text = text; }

    public void Report(double fraction) => Volatile.Write(ref _fraction, Math.Clamp(fraction, 0, 1));

    public void Close() => _done = true;

    // Leaves the message on screen until the user closes it.
    public void Hold(string text)
    {
        Step(text);
        Report(1);
        _failed = true;
        _closable = true;
        _thread.Join();
    }

    private void Run()
    {
        var config = new Config
        {
            cbSize = (uint)Marshal.SizeOf<Config>(),
            dwFlags = ShowProgressBar | CallbackTimer | CanBeMinimized,
            dwCommonButtons = CloseButton,
            pszWindowTitle = _title,
            pszMainInstruction = _title,
            pszContent = _text,
            pfCallback = Callback,
            cxWidth = 220,
        };
        _shownText = _text;
        try { TaskDialogIndirect(ref config, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); }
        catch (Exception e) when (e is EntryPointNotFoundException or DllNotFoundException) { /* no window; the update goes on */ }
        GC.KeepAlive(config.pfCallback);
    }

    private int Callback(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam, IntPtr data)
    {
        if (msg == Created)
        {
            _closeEnabled = _closable;
            SendMessageW(hwnd, EnableButton, IdClose, _closeEnabled ? 1 : 0);
            SetForegroundWindow(hwnd);
        }
        else if (msg == ButtonClicked)
        {
            return _closable || _done ? 0 : 1;
        }
        else if (msg == Timer)
        {
            if (_done) { SendMessageW(hwnd, ClickButton, IdClose, 0); return 0; }
            if (_closable != _closeEnabled) { _closeEnabled = _closable; SendMessageW(hwnd, EnableButton, IdClose, _closeEnabled ? 1 : 0); }
            var fraction = Volatile.Read(ref _fraction);
            var unknown = fraction < 0;
            if (unknown != _marquee)
            {
                _marquee = unknown;
                SendMessageW(hwnd, SetMarqueeBar, unknown ? 1 : 0, 0);
                SendMessageW(hwnd, RunMarquee, unknown ? 1 : 0, 0);
            }
            if (_failed) SendMessageW(hwnd, SetBarState, ErrorState, 0);
            if (!unknown) SendMessageW(hwnd, SetBarPos, (nint)Math.Round(fraction * 100), 0);
            var text = unknown || fraction >= 1 ? _text : $"{_text} {Math.Floor(fraction * 100)}%";
            if (text != _shownText)
            {
                _shownText = text;
                var ptr = Marshal.StringToHGlobalUni(text);
                SendMessageW(hwnd, SetElementText, 0, ptr);
                Marshal.FreeHGlobal(ptr);
            }
        }
        return 0;
    }

    private const int CanBeMinimized = 0x8000, ShowProgressBar = 0x200, CallbackTimer = 0x800, CloseButton = 0x20, IdClose = 8;
    private const uint Created = 0, ButtonClicked = 2, Timer = 4;
    private const uint ClickButton = 0x466, SetMarqueeBar = 0x467, SetBarPos = 0x46A, RunMarquee = 0x46B, SetElementText = 0x46C, EnableButton = 0x46F, SetBarState = 0x468;
    private const int ErrorState = 2;

    private delegate int DialogCallback(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam, IntPtr data);

    [StructLayout(LayoutKind.Sequential, Pack = 1, CharSet = CharSet.Unicode)]
    private struct Config
    {
        public uint cbSize;
        public IntPtr hwndParent;
        public IntPtr hInstance;
        public int dwFlags;
        public int dwCommonButtons;
        [MarshalAs(UnmanagedType.LPWStr)] public string pszWindowTitle;
        public IntPtr hMainIcon;
        [MarshalAs(UnmanagedType.LPWStr)] public string pszMainInstruction;
        [MarshalAs(UnmanagedType.LPWStr)] public string pszContent;
        public uint cButtons;
        public IntPtr pButtons;
        public int nDefaultButton;
        public uint cRadioButtons;
        public IntPtr pRadioButtons;
        public int nDefaultRadioButton;
        public IntPtr pszVerificationText;
        public IntPtr pszExpandedInformation;
        public IntPtr pszExpandedControlText;
        public IntPtr pszCollapsedControlText;
        public IntPtr hFooterIcon;
        public IntPtr pszFooter;
        public DialogCallback pfCallback;
        public IntPtr lpCallbackData;
        public uint cxWidth;
    }

    [DllImport("comctl32.dll", ExactSpelling = true)]
    private static extern int TaskDialogIndirect(ref Config config, IntPtr button, IntPtr radio, IntPtr verified);
    [DllImport("user32.dll", ExactSpelling = true)] private static extern IntPtr SendMessageW(IntPtr hwnd, uint msg, nint wParam, nint lParam);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("kernel32.dll")] private static extern ushort GetUserDefaultUILanguage();
}
