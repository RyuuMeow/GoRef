use super::*;
use std::ptr::null;
pub(super) fn record(w: i32, h: i32, p: &[u32]) {
    assert_eq!(p[0], 0);
    assert!(p.contains(&0xff242529) || p.contains(&0xfffafafa));
    let bytes: Vec<_> = p.iter().flat_map(|v| v.to_le_bytes()).collect();
    if w < 230 || h < 130 {
        return;
    }
    let theme = if p.contains(&0xfffafafa) {
        "light"
    } else {
        "dark"
    };
    let _ = std::fs::write(format!("../../popup-{theme}-{w}-{h}.bgra"), bytes);
}
fn entry(label: &str, icon: &str, parent: Option<usize>) -> Entry {
    (
        (if label.is_empty() {
            ""
        } else if icon == "trash" {
            "danger"
        } else {
            "item"
        })
        .into(),
        label.into(),
        !label.is_empty(),
        parent,
        icon.into(),
    )
}
#[test]
fn submenu_aim_only_protects_a_diagonal_path() {
    let right = RECT {
        left: 240,
        right: 470,
        top: 100,
        bottom: 270,
    };
    let left = RECT {
        left: -230,
        right: 0,
        ..right
    };
    let p = POINT { x: 120, y: 116 };
    assert!(!heads_into_child(p, POINT { x: 121, y: 148 }, right, 8));
    assert!(!heads_into_child(p, POINT { x: 150, y: 82 }, right, 8));
    assert!(heads_into_child(p, POINT { x: 160, y: 145 }, right, 8));
    assert!(heads_into_child(p, POINT { x: 72, y: 145 }, left, 8));
    assert!(!heads_into_child(p, POINT { x: 158, y: 145 }, left, 8));
    let mut tip = Tooltip::default();
    tip.watch(Some(1));
    let due = tip.due;
    tip.watch(Some(1));
    assert_eq!(tip.due, due);
    tip.watch(None);
    assert!(tip.due.is_none());
}
fn data() -> Vec<Entry> {
    let mut rows = vec![
        entry("符合選取範圍\tF", "fit", None),
        entry("", "", None),
        entry("快速排版", "grid", None),
    ];
    for (label, key) in [
        ("等高拼排", "justify"),
        ("網格排版", "grid"),
        ("瀑布流", "masonry"),
        ("水平排列", "row"),
        ("垂直排列", "column"),
        ("", ""),
        ("欄數、間距與排序…", "settings"),
    ] {
        rows.push(entry(label, key, Some(2)))
    }
    rows.extend([
        entry("對齊與分布", "align", None),
        entry("靠左對齊", "left", Some(10)),
        entry("排序並套用網格", "sort", None),
        entry("名稱", "", Some(12)),
        entry("建立群組\tCtrl+G", "group", None),
        entry("", "", None),
        entry("圖層順序", "layers", None),
        entry("移到最上層", "front", Some(16)),
        entry("水平翻轉圖片", "flip", None),
        entry("鎖定位置", "lock", None),
        entry("重新命名\tF2", "rename", None),
        entry("", "", None),
        entry("複製一份\tCtrl+D", "duplicate", None),
        entry("刪除\tDel", "trash", None),
    ]);
    rows[16].2 = false;
    rows
}
#[test]
#[ignore = "requires an interactive Windows desktop"]
fn windows_popup() {
    unsafe {
        let hwnd = CreateWindowExW(
            0,
            windows_sys::w!("STATIC"),
            null(),
            WS_POPUP,
            0,
            0,
            100,
            100,
            null_mut(),
            null_mut(),
            null_mut(),
            null(),
        );
        assert!(!hwnd.is_null());
        for scale in [1., 1.25, 1.5, 2.] {
            for light in [true, false] {
                let mut rows = vec![
                    entry("匯入素材…\tCtrl+I", "picture", None),
                    entry("加入網址…\tCtrl+K", "link", None),
                    entry("新增色票", "colors", None),
                    entry("新增 Box…\tB", "newBox", None),
                    entry("新增文字\tT", "text", None),
                    entry("", "", None),
                    entry("復原\tCtrl+Z", "undo", None),
                    entry("重做\tCtrl+Y", "redo", None),
                    entry("全選\tCtrl+A", "selectAll", None),
                    entry("排列全部", "grid", None),
                    entry("切換工具", "tools", None),
                    entry("", "", None),
                    entry("檢視畫布", "view", None),
                    entry("背景網格", "grid", None),
                    entry("素材庫\tCtrl+L", "layers", None),
                    entry("設定…\tCtrl+,", "settings", None),
                ];
                rows[6].2 = false;
                rows[7].2 = false;
                for i in [9, 10, 12, 13] {
                    rows.push(entry("測試", "", Some(i)))
                }
                let s = Style::new(
                    rows,
                    scale,
                    232,
                    light,
                    if light { 0x005bba } else { 0x89ebc7 },
                )
                .unwrap();
                let p = Window::new(hwnd).unwrap();
                let area = RECT {
                    left: 0,
                    top: 0,
                    right: 2000,
                    bottom: 1400,
                };
                let mut panel = Panel::new(&s, area, 20, 20, 0..s.rows.len(), None);
                panel.hot = Some(3);
                render::paint(p.0, &s, &panel).unwrap();
                let rows = vec![
                    entry("新增分頁\tCtrl+T", "add", None),
                    entry("重新開啟已關閉的分頁\tCtrl+Shift+T", "recent", None),
                    entry("", "", None),
                    entry("儲存\tCtrl+S", "save", None),
                    entry("另存新檔…\tCtrl+Shift+S", "saveAs", None),
                    entry("重新命名專案…\tF2", "rename", None),
                    entry("固定分頁", "pin", None),
                    entry("移至獨立視窗\tCtrl+Shift+M", "newWindow", None),
                    entry("在檔案總管中顯示", "folder", None),
                    entry("複製檔案路徑", "duplicate", None),
                    entry("", "", None),
                    entry("關閉分頁\tCtrl+W", "close", None),
                    entry("關閉其他分頁", "closeOthers", None),
                    entry("關閉右側分頁", "closeRight", None),
                    entry("關閉左側分頁", "closeLeft", None),
                    entry("關閉已儲存的分頁", "closeSaved", None),
                    entry("關閉所有分頁", "closeAll", None),
                ];
                let s = Style::new(
                    rows,
                    scale,
                    288,
                    light,
                    if light { 0x005bba } else { 0x89ebc7 },
                )
                .unwrap();
                let mut panel = Panel::new(&s, area, 20, 20, 0..s.rows.len(), None);
                panel.hot = Some(13);
                render::paint(p.0, &s, &panel).unwrap();
                assert!(s.rows.iter().all(|r| !r.clipped.get()));
                let mut rows = vec![
                    entry("將目前影格烘焙成圖片\tCtrl+Shift+B", "picture", None),
                    entry("短名稱", "picture", None),
                ];
                rows[0].2 = false;
                let s = Style::new(rows, scale, 232, light, 0x005bba).unwrap();
                let panel = Panel::new(&s, area, 20, 20, 0..2, None);
                render::paint(p.0, &s, &panel).unwrap();
                assert!(s.rows[0].clipped.get());
                assert!(!s.rows[1].clipped.get());
                let hover = POINT {
                    x: 52,
                    y: 20 + s.px(12),
                };
                assert_eq!(panel.row_at(&s, hover), Some(0));
                assert_eq!(panel.hit(&s, hover), None);
                let tip = Window::new(p.0).unwrap();
                render::tip(tip.0, &s, area, panel.bounds, 0).unwrap();
            }
        }
        for light in [true, false] {
            // Queue a single keyboard sequence for our window. With a timer,
            // unrelated mouse motion between ticks could reset the highlighted row.
            for key in [VK_DOWN, VK_RIGHT, VK_RETURN, VK_ESCAPE, VK_ESCAPE] {
                assert_ne!(PostMessageW(hwnd, WM_KEYDOWN, key as _, 1), 0);
            }
            let res = popup(
                hwnd as isize,
                data(),
                25.,
                35.,
                None,
                light,
                if light { 0x005bba } else { 0x89ebc7 },
                vec![],
                None,
                true,
                |_| {},
            );
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, hwnd, WM_KEYDOWN, WM_KEYDOWN, PM_REMOVE) != 0 {}
            assert_eq!(res.unwrap(), Some(3));
            assert_ne!(GetCapture(), hwnd);
        }
        // Move from File to Edit to View, then click the active tab. This only
        // posts to our own test window and never moves the desktop pointer.
        let point = |x: isize, y: isize| (y << 16) | x;
        let client = |x: f64| (x * GetDpiForWindow(hwnd).max(96) as f64 / 96.).round() as isize;
        for x in [60., 102.] {
            PostMessageW(hwnd, WM_MOUSEMOVE, 0, point(client(x), client(12.)));
        }
        PostMessageW(hwnd, WM_LBUTTONDOWN, 1, point(client(102.), client(12.)));
        PostMessageW(hwnd, WM_KEYDOWN, VK_RETURN as _, 1);
        let active = std::cell::RefCell::new(vec![]);
        let rows = vec![
            entry("檔案", "folder", None),
            entry("編輯", "edit", None),
            entry("檢視", "view", None),
        ];
        let r = popup(
            hwnd as isize,
            rows,
            0.,
            28.,
            None,
            false,
            0x89ebc7,
            vec![
                [0., 0., 40., 28., 0., 1.],
                [40., 0., 80., 28., 1., 2.],
                [80., 0., 120., 28., 2., 3.],
            ],
            Some(0),
            true,
            |i| active.borrow_mut().push(i),
        )
        .unwrap();
        assert_eq!(r, None);
        assert_eq!(active.into_inner(), vec![1, 2]);
        let mut msg = MSG::default();
        while PeekMessageW(&mut msg, hwnd, WM_KEYDOWN, WM_KEYDOWN, PM_REMOVE) != 0 {}
        PostMessageW(hwnd, WM_LBUTTONDOWN, 1, point(client(98.), client(45.)));
        PostMessageW(hwnd, WM_KEYDOWN, VK_RETURN as _, 1);
        let r = popup(
            hwnd as isize,
            vec![entry("目前順序", "", None), entry("名稱", "", None)],
            12.,
            59.,
            Some(204),
            true,
            0x005bba,
            vec![],
            None,
            true,
            |_| {},
        )
        .unwrap();
        assert_eq!(r, None);
        while PeekMessageW(&mut msg, hwnd, WM_KEYDOWN, WM_KEYDOWN, PM_REMOVE) != 0 {}
        for msg in [WM_LBUTTONDOWN, WM_LBUTTONUP] {
            PostMessageW(hwnd, msg, 0, point(client(98.), client(106.)));
        }
        PostMessageW(hwnd, WM_KEYDOWN, VK_ESCAPE as _, 1);
        let selected = popup(
            hwnd as isize,
            vec![entry("目前順序", "", None), entry("名稱", "", None)],
            12.,
            59.,
            Some(204),
            true,
            0x005bba,
            vec![],
            None,
            true,
            |_| {},
        )
        .unwrap();
        assert_eq!(selected, Some(1));
        while PeekMessageW(&mut msg, hwnd, WM_KEYDOWN, WM_KEYDOWN, PM_REMOVE) != 0 {}
        DestroyWindow(hwnd);
    }
}
#[test]
fn navigation_and_edges() {
    let s = Style::new(data(), 1.5, 232, false, 0).unwrap();
    assert_eq!(s.width, 348);
    let area = RECT {
        left: 0,
        top: 0,
        right: 900,
        bottom: 600,
    };
    let mut p = Panel::new(&s, area, 870, 570, 0..s.rows.len(), None);
    assert_eq!(p.bounds.right, 900);
    assert_eq!(p.bounds.bottom, 600);
    p.hot = Some(14);
    p.select(&s, 1, false);
    assert_eq!(p.hot, Some(18));
    let child = Panel::new(&s, area, p.bounds.right - 1, 550, 0..s.rows.len(), Some(2));
    assert!(child.bounds.right <= p.bounds.left + 1);
    assert_eq!(child.ids.len(), 7);
    let small = RECT {
        bottom: 125,
        ..area
    };
    let mut menu = Panel::new(&s, small, 90, 30, 0..s.rows.len(), None);
    menu.select(&s, -1, true);
    assert_eq!(menu.visible(&s).last().unwrap().0, 23);
    menu.select(&s, 1, false);
    assert_eq!(menu.hot, Some(0));
    assert_eq!(menu.first, 0);
}
#[test]
fn validate_tree() {
    assert!(Style::new(vec![entry("a", "", Some(0))], 1., 232, false, 0).is_err())
}
