//! Owned, non-activating Win32 popup windows. Draw the entire surface once,
//! including arrows and border, so the system menu theme can't paint over it.
use crate::project::Result;
use std::{
    mem::size_of,
    ptr::{null, null_mut},
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT, SIZE},
    Graphics::Gdi::*,
    UI::{HiDpi::GetDpiForWindow, Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};
mod render;
#[cfg(test)]
mod tests;

type Entry = (String, String, bool, Option<usize>, String);
#[derive(Default)]
struct Row {
    clipped: std::cell::Cell<bool>,
    natural_width: std::cell::OnceCell<i32>,
    label: Vec<u16>,
    hint: Vec<u16>,
    glyph: String,
    enabled: bool,
    checked: bool,
    danger: bool,
    separator: bool,
    parent: Option<usize>,
    branch: bool,
}
struct Style {
    scale: f64,
    width: i32,
    rows: Vec<Row>,
    typography: Option<render::Typography>,
    light: bool,
    accent: u32,
}
impl Style {
    fn px(&self, v: i32) -> i32 {
        (self.scale * v as f64).round() as i32
    }
    fn height(&self, i: usize) -> i32 {
        self.px(if self.rows[i].separator { 7 } else { 28 })
    }
    fn new(input: Vec<Entry>, scale: f64, width: i32, light: bool, accent: u32) -> Result<Self> {
        let mut rows: Vec<Row> = Vec::with_capacity(input.len());
        for (kind, text, enabled, parent, glyph) in input {
            if let Some(p) = parent {
                let r = rows
                    .get_mut(p)
                    .filter(|r| r.parent.is_none() && !r.separator)
                    .ok_or(crate::i18n::tr("Invalid submenu"))?;
                r.branch = true;
            }
            let (label, hint) = text.split_once('\t').unwrap_or((&text, ""));
            rows.push(Row {
                label: label.encode_utf16().collect(),
                clipped: Default::default(),
                natural_width: Default::default(),
                hint: hint.encode_utf16().take(48).collect(),
                glyph,
                enabled: enabled && !kind.is_empty(),
                checked: kind == "checked",
                danger: kind == "danger",
                separator: kind.is_empty(),
                parent,
                branch: false,
            });
        }
        Ok(Self {
            scale,
            width: (width.clamp(100, 480) as f64 * scale).round() as i32,
            light,
            accent: accent & 0xffffff,
            rows,
            typography: unsafe { render::Typography::new(scale as f32).ok() },
        })
    }
}
fn contains(r: RECT, p: POINT) -> bool {
    p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom
}
struct Panel {
    ids: Vec<usize>,
    first: usize,
    hot: Option<usize>,
    bounds: RECT,
}
impl Panel {
    fn new(
        s: &Style,
        work: RECT,
        x: i32,
        y: i32,
        range: std::ops::Range<usize>,
        parent: Option<usize>,
    ) -> Self {
        let ids: Vec<_> = range.filter(|i| s.rows[*i].parent == parent).collect();
        let pad = s.px(4);
        let w = s.width.min(work.right - work.left);
        let h =
            (2 * pad + ids.iter().map(|i| s.height(*i)).sum::<i32>()).min(work.bottom - work.top);
        let x = if parent.is_some() && x + w > work.right {
            x - 2 * w + 2
        } else {
            x
        };
        let left = x.clamp(work.left, work.right - w);
        let top = y.clamp(work.top, work.bottom - h);
        Self {
            ids,
            first: 0,
            hot: None,
            bounds: RECT {
                left,
                top,
                right: left + w,
                bottom: top + h,
            },
        }
    }
    fn visible<'a>(&'a self, s: &'a Style) -> impl Iterator<Item = (usize, i32)> + 'a {
        let mut y = s.px(4);
        self.ids[self.first..]
            .iter()
            .copied()
            .map(move |i| {
                let top = y;
                y += s.height(i);
                (i, top)
            })
            .take_while(move |(i, top)| {
                top + s.height(*i) + s.px(4) <= self.bounds.bottom - self.bounds.top
            })
    }
    fn hit(&self, s: &Style, p: POINT) -> Option<usize> {
        self.row_at(s, p).filter(|i| s.rows[*i].enabled)
    }
    fn row_at(&self, s: &Style, p: POINT) -> Option<usize> {
        if !contains(self.bounds, p) {
            return None;
        }
        self.visible(s).find_map(|(i, y)| {
            (p.y >= self.bounds.top + y && p.y < self.bounds.top + y + s.height(i)).then_some(i)
        })
    }
    fn scroll(&mut self, s: &Style, delta: i32) {
        if delta < 0 {
            self.first = self.first.saturating_sub(3)
        } else {
            for _ in 0..3 {
                if self.visible(s).last().map(|v| v.0) == self.ids.last().copied() {
                    break;
                }
                self.first = (self.first + 1).min(self.ids.len())
            }
        }
        self.hot = None;
    }
    fn select(&mut self, s: &Style, dir: i32, edge: bool) {
        let choices: Vec<_> = self
            .ids
            .iter()
            .copied()
            .filter(|i| s.rows[*i].enabled)
            .collect();
        if choices.is_empty() {
            return;
        }
        let pos = choices.iter().position(|i| Some(*i) == self.hot);
        let index = match pos {
            Some(n) if !edge => (n as i32 + dir).rem_euclid(choices.len() as i32) as usize,
            _ if dir > 0 => 0,
            _ => choices.len() - 1,
        };
        self.highlight(s, choices[index]);
    }
    fn highlight(&mut self, s: &Style, i: usize) {
        self.hot = Some(i);
        let pos = self.ids.iter().position(|id| *id == i).unwrap();
        if pos < self.first {
            self.first = pos
        }
        let mut used = s.px(4) * 2;
        for j in (self.first..=pos).rev() {
            used += s.height(self.ids[j]);
            if used > self.bounds.bottom - self.bounds.top {
                self.first = j + 1;
                break;
            }
        }
    }
}
struct Window(HWND);
impl Window {
    unsafe fn new(owner: HWND) -> Result<Self> {
        let h = CreateWindowExW(
            WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_LAYERED,
            windows_sys::w!("STATIC"),
            null(),
            WS_POPUP,
            0,
            0,
            0,
            0,
            owner,
            null_mut(),
            null_mut(),
            null(),
        );
        if h.is_null() {
            Err(crate::i18n::tr("Could not create menu window").into())
        } else {
            Ok(Self(h))
        }
    }
}
impl Drop for Window {
    fn drop(&mut self) {
        unsafe {
            DestroyWindow(self.0);
        }
    }
}
struct Capture {
    owner: HWND,
    timer: usize,
    focus: HWND,
}
impl Capture {
    unsafe fn begin(owner: HWND) -> Result<Self> {
        let timer = SetTimer(null_mut(), 0, 30, None);
        if timer == 0 {
            return Err(crate::i18n::tr("Could not create menu timer").into());
        }
        let focus = GetFocus();
        if !focus.is_null() && IsChild(owner, focus) != 0 {
            SetFocus(owner);
        }
        SetCapture(owner);
        SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
        Ok(Self {
            owner,
            timer,
            focus,
        })
    }
}
impl Drop for Capture {
    fn drop(&mut self) {
        unsafe {
            KillTimer(null_mut(), self.timer);
            if GetCapture() == self.owner {
                ReleaseCapture();
            }
            if GetFocus() == self.owner && IsWindow(self.focus) != 0 {
                SetFocus(self.focus);
            }
        }
    }
}
struct Tab {
    bounds: RECT,
    start: usize,
    end: usize,
}
// A vertical sweep over siblings must never inherit a delay from the
// previous branch. Only protect a diagonal path into the open child.
fn heads_into_child(from: POINT, to: POINT, child: RECT, pad: i32) -> bool {
    let dx = to.x - from.x;
    let dy = to.y - from.y;
    if dx == 0 || dx.abs() * 2 < dy.abs() {
        return false;
    }
    let edge = if from.x <= child.left && dx > 0 {
        child.left
    } else if from.x >= child.right && dx < 0 {
        child.right
    } else {
        return false;
    };
    let y = from.y as f64 + dy as f64 * (edge - from.x) as f64 / dx as f64;
    y >= (child.top - pad) as f64 && y <= (child.bottom + pad) as f64
}
#[derive(Default)]
struct Tooltip {
    target: Option<usize>,
    due: Option<Instant>,
    window: Option<Window>,
}
impl Tooltip {
    fn watch(&mut self, id: Option<usize>) {
        if self.target == id {
            return;
        }
        self.target = id;
        self.window = None;
        self.due = id.map(|_| Instant::now() + Duration::from_millis(360));
    }
    unsafe fn tick(&mut self, menu: &Menu, p: POINT) {
        if !self.due.is_some_and(|due| Instant::now() >= due) {
            return;
        }
        self.due = None;
        let Some(id) = self.target else { return };
        let panel = menu.at_point(p);
        if panel.row_at(&menu.s, p) != Some(id) {
            return;
        }
        let Ok(tip) = Window::new(menu.window.0) else {
            return;
        };
        let style = GetWindowLongW(tip.0, GWL_EXSTYLE);
        SetWindowLongW(tip.0, GWL_EXSTYLE, style | WS_EX_TRANSPARENT as i32);
        let mut anchor = menu.root.bounds;
        if let Some(c) = &menu.child {
            anchor.left = anchor.left.min(c.bounds.left);
            anchor.right = anchor.right.max(c.bounds.right);
        }
        anchor.top = p.y - menu.s.px(14);
        if render::tip(tip.0, &menu.s, menu.monitor, anchor, id).is_ok() {
            self.window = Some(tip);
        }
    }
}
struct Menu {
    monitor: RECT,
    s: Style,
    work: RECT,
    tabs: Vec<Tab>,
    active: Option<usize>,
    root: Panel,
    child: Option<Panel>,
    sub_window: Window,
    window: Window,
}
impl Menu {
    fn at_point(&self, p: POINT) -> &Panel {
        self.child
            .as_ref()
            .filter(|c| contains(c.bounds, p))
            .unwrap_or(&self.root)
    }
    fn tab_at(&self, p: POINT) -> Option<usize> {
        self.tabs.iter().position(|t| contains(t.bounds, p))
    }
    fn switch(&mut self, i: usize, keyboard: bool, notify: &impl Fn(usize)) {
        let tab = &self.tabs[i];
        self.child = None;
        self.active = Some(i);
        self.root = Panel::new(
            &self.s,
            self.work,
            tab.bounds.left,
            tab.bounds.bottom,
            tab.start..tab.end,
            None,
        );
        if keyboard {
            self.root.select(&self.s, 1, true)
        }
        notify(i);
    }
    fn expand(&mut self, keyboard: bool) {
        self.child = None;
        let Some(i) = self.root.hot else { return };
        if !self.s.rows[i].branch {
            return;
        }
        let Some((_, y)) = self.root.visible(&self.s).find(|(id, _)| *id == i) else {
            return;
        };
        let mut panel = Panel::new(
            &self.s,
            self.work,
            self.root.bounds.right - 1,
            self.root.bounds.top + y - self.s.px(4),
            0..self.s.rows.len(),
            Some(i),
        );
        if keyboard {
            panel.select(&self.s, 1, true)
        }
        self.child = Some(panel)
    }
    fn paint(&self) -> Result<()> {
        render::paint(self.window.0, &self.s, &self.root)?;
        if let Some(p) = &self.child {
            render::paint(self.sub_window.0, &self.s, p)?
        } else {
            unsafe {
                ShowWindow(self.sub_window.0, SW_HIDE);
            }
        }
        Ok(())
    }
    fn current(&mut self) -> &mut Panel {
        self.child.as_mut().unwrap_or(&mut self.root)
    }
    unsafe fn track(mut self, owner: HWND, notify: impl Fn(usize)) -> Result<Option<usize>> {
        let capture = Capture::begin(owner)?;
        self.paint()?;
        let mut tooltip = Tooltip::default();
        let mut pending: Option<(Instant, Option<usize>)> = None;
        let mut previous = POINT::default();
        GetCursorPos(&mut previous);
        let mut pressed = None;
        let mut msg = MSG::default();
        loop {
            let r = GetMessageW(&mut msg, null_mut(), 0, 0);
            if r <= 0 {
                if r == 0 {
                    PostQuitMessage(msg.wParam as i32);
                }
                break;
            }
            if msg.message == WM_TIMER && msg.wParam == capture.timer && msg.hwnd.is_null() {
                if IsWindow(owner) == 0
                    || GetCapture() != owner
                    || (IsWindowVisible(owner) != 0 && GetActiveWindow() != owner)
                {
                    break;
                }
                tooltip.tick(&self, previous);
                if let Some((due, i)) = pending {
                    if Instant::now() >= due {
                        self.root.hot = i;
                        self.expand(false);
                        pending = None;
                        self.paint()?;
                    }
                }
                continue;
            }
            let mut p = msg.pt;
            // Use the captured owner's client coordinates for mouse messages.
            if msg.hwnd == owner && (WM_MOUSEMOVE..=WM_MBUTTONDBLCLK).contains(&msg.message) {
                p = POINT {
                    x: msg.lParam as i16 as i32,
                    y: (msg.lParam >> 16) as i16 as i32,
                };
                ClientToScreen(owner, &mut p);
            }
            if matches!(
                msg.message,
                WM_KEYDOWN
                    | WM_SYSKEYDOWN
                    | WM_MOUSEWHEEL
                    | WM_LBUTTONDOWN
                    | WM_RBUTTONDOWN
                    | WM_MBUTTONDOWN
            ) {
                tooltip.watch(None);
            }
            match msg.message {
                WM_KEYDOWN | WM_SYSKEYDOWN => {
                    pending = None;
                    let key = msg.wParam as u16;
                    let open = self.child.is_some();
                    let hot = self.current().hot;
                    match key {
                        VK_ESCAPE if open => self.child = None,
                        VK_ESCAPE | VK_MENU | VK_F10 => break,
                        VK_F4 if msg.message == WM_KEYDOWN => break,
                        VK_UP | VK_DOWN | VK_HOME | VK_END => {
                            let dir = if key == VK_UP || key == VK_END { -1 } else { 1 };
                            self.child.as_mut().unwrap_or(&mut self.root).select(
                                &self.s,
                                dir,
                                key == VK_HOME || key == VK_END,
                            );
                        }
                        VK_RETURN | VK_SPACE => {
                            if let Some(i) = hot {
                                if self.s.rows[i].branch {
                                    self.expand(true)
                                } else {
                                    return Ok(Some(i));
                                }
                            }
                        }
                        VK_LEFT if open => self.child = None,
                        VK_RIGHT if !open && hot.is_some_and(|i| self.s.rows[i].branch) => {
                            self.expand(true)
                        }
                        VK_LEFT | VK_RIGHT => {
                            if let Some(i) = self.active {
                                let n = self.tabs.len();
                                self.switch(
                                    (i + if key == VK_LEFT { n - 1 } else { 1 }) % n,
                                    true,
                                    &notify,
                                );
                            }
                        }
                        VK_F4 if msg.message == WM_SYSKEYDOWN => {
                            PostMessageW(owner, WM_CLOSE, 0, 0);
                            break;
                        }
                        _ => continue,
                    }
                    self.paint()?;
                }
                WM_KEYUP | WM_SYSKEYUP | WM_CHAR | WM_SYSCHAR => {}
                WM_MOUSEMOVE => {
                    if previous.x == p.x && previous.y == p.y {
                        continue;
                    }
                    let from = previous;
                    previous = p;
                    tooltip.watch(
                        self.at_point(p)
                            .row_at(&self.s, p)
                            .filter(|i| self.s.rows[*i].clipped.get()),
                    );
                    SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
                    let old = pending.take();
                    if let Some(i) = self.tab_at(p) {
                        if self.active != Some(i) {
                            self.switch(i, false, &notify);
                            self.paint()?
                        }
                        continue;
                    }
                    if let Some(child) = self.child.as_mut().filter(|c| contains(c.bounds, p)) {
                        let hit = child.hit(&self.s, p);
                        if hit != child.hot {
                            child.hot = hit;
                            self.paint()?
                        }
                        continue;
                    }
                    let hit = self.root.hit(&self.s, p);
                    let delay = |ms| Some((Instant::now() + Duration::from_millis(ms), hit));
                    if let Some(child) = &mut self.child {
                        if !contains(self.root.bounds, p) {
                            continue;
                        }
                        if hit == self.root.hot {
                            if child.hot.take().is_some() {
                                self.paint()?;
                            }
                            continue;
                        }
                        if heads_into_child(from, p, child.bounds, self.s.px(8)) {
                            pending = old.filter(|(_, i)| *i == hit).or_else(|| delay(110));
                            continue;
                        }
                        self.child = None;
                    }
                    if self.root.hot != hit {
                        self.root.hot = hit;
                        self.paint()?;
                    }
                    if hit.is_some_and(|id| self.s.rows[id].branch) {
                        pending = old.filter(|(_, i)| *i == hit).or_else(|| delay(95));
                    }
                }
                WM_MOUSEWHEEL => {
                    pending = None;
                    let d = (msg.wParam >> 16) as i16;
                    if let Some(child) = self.child.as_mut().filter(|c| contains(c.bounds, p)) {
                        child.scroll(&self.s, if d > 0 { -1 } else { 1 })
                    } else if contains(self.root.bounds, p) {
                        self.child = None;
                        self.root.scroll(&self.s, if d > 0 { -1 } else { 1 })
                    }
                    self.paint()?
                }
                WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_LBUTTONUP | WM_RBUTTONUP
                | WM_LBUTTONDBLCLK | WM_RBUTTONDBLCLK => {
                    pending = None;
                    let down = !matches!(msg.message, WM_LBUTTONUP | WM_RBUTTONUP);
                    if let Some(i) = self.tab_at(p) {
                        if down {
                            if Some(i) == self.active {
                                break;
                            }
                            self.switch(i, false, &notify);
                            self.paint()?
                        }
                        continue;
                    }
                    let child = self.child.as_ref().filter(|c| contains(c.bounds, p));
                    let panel = child.unwrap_or(&self.root);
                    if !contains(panel.bounds, p) {
                        break;
                    }
                    let hit = panel.hit(&self.s, p);
                    if down {
                        pressed = hit;
                        if let Some(i) = hit {
                            if child.is_none() {
                                self.root.hot = hit;
                                if self.s.rows[i].branch {
                                    self.expand(false)
                                } else {
                                    self.child = None
                                }
                            } else {
                                self.current().hot = hit
                            }
                            self.paint()?
                        }
                    } else if hit.is_some()
                        && pressed.take() == hit
                        && !self.s.rows[hit.unwrap()].branch
                    {
                        return Ok(hit);
                    }
                }
                WM_MBUTTONDOWN | WM_CANCELMODE => break,
                WM_SETCURSOR if msg.hwnd == owner => {
                    SetCursor(LoadCursorW(null_mut(), IDC_ARROW));
                }
                _ => {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        }
        Ok(None)
    }
}
#[allow(clippy::too_many_arguments)]
pub fn popup(
    owner: isize,
    rows: Vec<Entry>,
    x: f64,
    y: f64,
    width: Option<i32>,
    light: bool,
    accent: u32,
    tab_data: Vec<[f64; 6]>,
    active: Option<usize>,
    keyboard: bool,
    notify: impl Fn(usize),
) -> Result<Option<usize>> {
    unsafe {
        let hwnd = owner as HWND;
        let scale = GetDpiForWindow(hwnd).max(96) as f64 / 96.;
        let mut origin = POINT::default();
        if ClientToScreen(hwnd, &mut origin) == 0 {
            return Err(crate::i18n::tr("Could not position menu").into());
        }
        let dx = |n: f64| origin.x + (n * scale).round() as i32;
        let dy = |n: f64| origin.y + (n * scale).round() as i32;
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as _,
            ..Default::default()
        };
        if GetMonitorInfoW(
            MonitorFromPoint(POINT { x: dx(x), y: dy(y) }, MONITOR_DEFAULTTONEAREST),
            &mut info,
        ) == 0
        {
            return Err(crate::i18n::tr("Could not locate screen").into());
        }
        let mut work = info.rcWork;
        // Keep the long tab commands and their accelerators on one line.
        // A context menu should not inherit a dropdown's 12-row height cap.
        let wide = rows
            .iter()
            .any(|r| r.4 == "closeOthers" || r.1.ends_with("\tCtrl+Shift+M"));
        let default_width = if wide { 288 } else { 232 };
        let s = Style::new(rows, scale, width.unwrap_or(default_width), light, accent)?;
        let mut tabs = vec![];
        for [l, t, r, b, start, end] in tab_data {
            if start < 0. || end <= start || end as usize > s.rows.len() {
                return Err(crate::i18n::tr("Invalid menu bounds").into());
            }
            tabs.push(Tab {
                bounds: RECT {
                    left: dx(l),
                    top: dy(t),
                    right: dx(r),
                    bottom: dy(b),
                },
                start: start as usize,
                end: end as usize,
            });
        }
        let range = if let Some(i) = active {
            let tab = tabs.get(i).ok_or(crate::i18n::tr("Invalid menu"))?;
            tab.start..tab.end
        } else {
            0..s.rows.len()
        };
        // Keep the initiating button uncovered, including near the screen edge.
        // Clicking the active trigger falls outside the popup and dismisses it.
        if width.is_some() || active.is_some() {
            let below = dy(y);
            let above = below - s.px(28);
            let height = 2 * s.px(4)
                + range
                    .clone()
                    .filter(|i| s.rows[*i].parent.is_none())
                    .map(|i| s.height(i))
                    .sum::<i32>();
            let cap = if width.is_some() {
                s.px(28) * 12 + 2 * s.px(4)
            } else {
                work.bottom - work.top
            };
            if work.bottom - below >= height.min(cap) || work.bottom - below >= above - work.top {
                work.top = below;
                work.bottom = work.bottom.min(below + cap);
            } else {
                work.bottom = above;
                work.top = work.top.max(above - cap);
            }
        }
        let mut root = Panel::new(&s, work, dx(x), dy(y), range, None);
        if keyboard {
            if let Some(i) = root
                .ids
                .iter()
                .copied()
                .find(|i| s.rows[*i].checked && s.rows[*i].enabled)
            {
                root.highlight(&s, i)
            } else {
                root.select(&s, 1, true)
            }
        }
        let window = Window::new(hwnd)?;
        let sub_window = Window::new(window.0)?;
        Menu {
            monitor: info.rcWork,
            s,
            work,
            tabs,
            active,
            root,
            child: None,
            window,
            sub_window,
        }
        .track(hwnd, notify)
    }
}
