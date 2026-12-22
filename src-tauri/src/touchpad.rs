//! A precision touchpad's two-finger scroll makes no WM_MOUSEWHEEL the desktop.rs hook can see (measured: not one
//! event, over the pinned window or over Chrome), so the pinned window never scrolled. Read the fingers with Raw Input
//! instead and hand the movement to the same path as a wheel turn.
//! ponytail: vertical only, no inertia after the fingers lift; add a decaying tail here if it feels stiff.

#![allow(unsafe_op_in_unsafe_fn)] // the unsafe fns here are thin Win32 wrappers

use std::{collections::HashMap, ffi::c_void, ptr::{null, null_mut}, thread};

type H = isize;

/// Wheel units (120 = one notch, about 100px) for a swipe over the whole height of the pad. The knob for scroll speed.
const PAD_HEIGHT_UNITS: f32 = 1200.0;

#[link(name = "user32")]
unsafe extern "system" {
    fn CreateWindowExW(ex: u32, class: *const u16, name: *const u16, style: u32, x: i32, y: i32, w: i32, h: i32, parent: H, menu: H, inst: H, param: *const c_void) -> H;
    fn RegisterRawInputDevices(d: *const Device, n: u32, size: u32) -> i32;
    fn GetRawInputData(input: isize, cmd: u32, data: *mut c_void, size: *mut u32, header: u32) -> u32;
    fn GetRawInputDeviceInfoW(dev: H, cmd: u32, data: *mut c_void, size: *mut u32) -> u32;
    fn GetMessageW(msg: *mut [u64; 6], h: H, min: u32, max: u32) -> i32;
    fn DispatchMessageW(msg: *const [u64; 6]) -> isize;
    fn GetCursorPos(p: *mut [i32; 2]) -> i32;
}

#[link(name = "hid")]
unsafe extern "system" {
    fn HidP_GetSpecificValueCaps(kind: i32, page: u16, link: u16, usage: u16, caps: *mut [u32; 18], len: *mut u16, pre: *const u64) -> i32;
    fn HidP_GetUsageValue(kind: i32, page: u16, link: u16, usage: u16, value: *mut u32, pre: *const u64, report: *const u8, len: u32) -> i32;
    fn HidP_GetUsages(kind: i32, page: u16, link: u16, usages: *mut u16, n: *mut u32, pre: *const u64, report: *const u8, len: u32) -> i32;
}

#[link(name = "advapi32")]
unsafe extern "system" {
    fn RegGetValueW(key: isize, sub: *const u16, value: *const u16, flags: u32, kind: *mut u32, data: *mut u32, size: *mut u32) -> i32;
}

#[repr(C)]
struct Device { page: u16, usage: u16, flags: u32, target: H }

const OK: i32 = 0x0011_0000; // HIDP_STATUS_SUCCESS
const WM_INPUT: u32 = 0xFF;

#[derive(Default)]
struct Fingers {
    /// Contact id to its last y, for the fingers now on the pad.
    down: HashMap<u32, i32>,
    /// Contacts of the current frame still to come (a pad may split one frame over several reports).
    left: u32,
}

impl Fingers {
    /// One finger's report: how far the two-finger pair moved because of it, in pad units. Each finger counts half,
    /// so both moving together add up to their movement and a pinch cancels out.
    fn contact(&mut self, id: u32, tip: bool, y: i32) -> f32 {
        if !tip {
            self.down.remove(&id);
            return 0.0;
        }
        match self.down.insert(id, y) {
            Some(old) if self.down.len() == 2 => (y - old) as f32 / 2.0,
            _ => 0.0,
        }
    }
}

/// Fingers down the pad scroll the page up (Windows' default) unless the user reversed it in Settings.
fn natural_direction() -> bool {
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (sub, name) = (wide(r"Software\Microsoft\Windows\CurrentVersion\PrecisionTouchPad"), wide("ScrollDirection"));
    let (mut value, mut size) = (0u32, 4u32);
    // HKEY_CURRENT_USER, RRF_RT_REG_DWORD
    let rc = unsafe { RegGetValueW(0x8000_0001u32 as i32 as isize, sub.as_ptr(), name.as_ptr(), 0x10, null_mut(), &mut value, &mut size) };
    rc != 0 || value == 0
}

/// Reads one WM_INPUT: the wheel units the two fingers moved.
unsafe fn read(input: isize, fingers: &mut Fingers) -> f32 {
    let mut size = 0u32;
    GetRawInputData(input, 0x1000_0003, null_mut(), &mut size, 24); // RID_INPUT; 24 = RAWINPUTHEADER
    if size < 32 {
        return 0.0;
    }
    let mut buf = vec![0u64; size.div_ceil(8) as usize];
    if GetRawInputData(input, 0x1000_0003, buf.as_mut_ptr().cast(), &mut size, 24) != size {
        return 0.0;
    }
    let dev = buf[1] as H;
    let (len, count) = (buf[3] as u32, (buf[3] >> 32) as u32); // RAWHID dwSizeHid, dwCount
    if len == 0 || 32 + len as usize * count as usize > size as usize {
        return 0.0;
    }
    let data = std::slice::from_raw_parts(buf.as_ptr().cast::<u8>().add(32), len as usize * count as usize);
    let mut n = 0u32;
    GetRawInputDeviceInfoW(dev, 0x2000_0005, null_mut(), &mut n); // RIDI_PREPARSEDDATA
    let mut pre = vec![0u64; n.div_ceil(8) as usize];
    if n == 0 || GetRawInputDeviceInfoW(dev, 0x2000_0005, pre.as_mut_ptr().cast(), &mut n) == u32::MAX {
        return 0.0;
    }
    let pre = pre.as_ptr();
    // One Y cap per finger slot in a report: word 1 holds its link collection (high half), word 11 its logical maximum.
    let mut caps = [[0u32; 18]; 10];
    let mut slots = caps.len() as u16;
    if HidP_GetSpecificValueCaps(0, 1, 0, 0x31, caps.as_mut_ptr(), &mut slots, pre) != OK {
        return 0.0;
    }
    let mut moved = 0.0;
    for report in data.chunks(len as usize) {
        let value = |page, link, usage| {
            let mut v = 0u32;
            (HidP_GetUsageValue(0, page, link, usage, &mut v, pre, report.as_ptr(), len) == OK).then_some(v)
        };
        // Contact count: set in a frame's first report, 0 in the rest.
        match value(0x0D, 0, 0x54) {
            Some(c) if c > 0 => fingers.left = c,
            _ => {}
        }
        for cap in &caps[..slots as usize] {
            if fingers.left == 0 {
                break; // the remaining slots are padding, all zeros
            }
            fingers.left -= 1;
            let (link, max) = ((cap[1] >> 16) as u16, cap[11] as i32);
            let (Some(id), Some(y)) = (value(0x0D, link, 0x51), value(1, link, 0x31)) else { continue };
            let mut usages = [0u16; 8];
            let mut got = usages.len() as u32;
            let tip = HidP_GetUsages(0, 0x0D, link, usages.as_mut_ptr(), &mut got, pre, report.as_ptr(), len) == OK
                && usages[..got as usize].contains(&0x42);
            if max > 0 {
                moved += fingers.contact(id, tip, y as i32) / max as f32 * PAD_HEIGHT_UNITS;
            }
        }
    }
    moved
}

/// A thread of its own with a hidden message-only window. `wheel(x, y, delta)` gets the movement at the pointer.
pub fn start(wheel: unsafe fn(i32, i32, i16) -> bool) {
    thread::spawn(move || unsafe {
        let class: Vec<u16> = "STATIC\0".encode_utf16().collect();
        let h = CreateWindowExW(0, class.as_ptr(), null(), 0, 0, 0, 0, 0, -3, 0, 0, null()); // -3 = HWND_MESSAGE
        // Digitizer / touch pad; RIDEV_INPUTSINK: also while another window has the focus.
        let d = Device { page: 0x0D, usage: 0x05, flags: 0x100, target: h };
        if h == 0 || RegisterRawInputDevices(&d, 1, size_of::<Device>() as u32) == 0 {
            eprintln!("touchpad raw input could not be registered");
            return;
        }
        let mut fingers = Fingers::default();
        let mut rest = 0.0f32; // the part of a unit not sent yet
        let mut msg = [0u64; 6];
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            if msg[1] as u32 == WM_INPUT {
                let moved = read(msg[3] as isize, &mut fingers);
                rest += if natural_direction() { moved } else { -moved };
                let delta = rest.trunc();
                let mut at = [0i32; 2];
                if delta != 0.0 && GetCursorPos(&mut at) != 0 {
                    wheel(at[0], at[1], delta.clamp(-32000.0, 32000.0) as i16);
                    rest -= delta;
                }
            }
            DispatchMessageW(&msg); // DefWindowProc frees the raw input
        }
    });
}

#[cfg(test)]
mod tests {
    use super::Fingers;

    #[test]
    fn only_two_fingers_scroll() {
        let mut f = Fingers::default();
        assert_eq!(f.contact(0, true, 100), 0.0);
        assert_eq!(f.contact(0, true, 130), 0.0); // one finger moves the pointer
        assert_eq!(f.contact(1, true, 100), 0.0); // the second lands
        assert_eq!(f.contact(0, true, 150) + f.contact(1, true, 120), 20.0); // together: their movement
        assert_eq!(f.contact(0, true, 160) + f.contact(1, true, 110), 0.0); // pinch
        f.contact(2, true, 0);
        assert_eq!(f.contact(0, true, 200), 0.0); // three fingers: a Windows gesture
        f.contact(2, false, 0);
        f.contact(1, false, 110);
        assert_eq!(f.contact(0, true, 260), 0.0); // one left
    }
}
