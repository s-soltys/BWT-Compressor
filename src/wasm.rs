// Raw WebAssembly exports for the browser demo on GitHub Pages.
// No wasm-bindgen: the JS side manages a linear-memory buffer via alloc/release
// and reads results through out_ptr/out_len.
#![cfg(target_arch = "wasm32")]

use crate::{bwt, mtf, rle};

static mut OUT_PTR: *mut u8 = std::ptr::null_mut();
static mut OUT_LEN: usize = 0;
static mut PRIMARY: u32 = 0;

unsafe fn set_output(data: Vec<u8>) {
    if !OUT_PTR.is_null() {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(
            OUT_PTR, OUT_LEN,
        )));
    }
    let mut boxed = data.into_boxed_slice();
    OUT_PTR = boxed.as_mut_ptr();
    OUT_LEN = boxed.len();
    std::mem::forget(boxed);
}

fn input<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    unsafe { std::slice::from_raw_parts(ptr, len) }
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut boxed = vec![0u8; len].into_boxed_slice();
    let ptr = boxed.as_mut_ptr();
    std::mem::forget(boxed);
    ptr
}

#[no_mangle]
pub extern "C" fn release(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    unsafe {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
    }
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    unsafe { OUT_PTR }
}

#[no_mangle]
pub extern "C" fn out_len() -> usize {
    unsafe { OUT_LEN }
}

#[no_mangle]
pub extern "C" fn bwt_primary() -> u32 {
    unsafe { PRIMARY }
}

#[no_mangle]
pub extern "C" fn compress_pipe(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    unsafe { set_output(crate::compress(data)) };
    0
}

#[no_mangle]
pub extern "C" fn decompress_pipe(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    match crate::decompress(data) {
        Ok(out) => {
            unsafe { set_output(out) };
            0
        }
        Err(_) => 1,
    }
}

#[no_mangle]
pub extern "C" fn stage_rle(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    unsafe { set_output(rle::encode(data)) };
    0
}

#[no_mangle]
pub extern "C" fn stage_bwt(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    let (encoded, primary) = bwt::encode(data);
    unsafe {
        PRIMARY = primary as u32;
        set_output(encoded);
    }
    0
}

#[no_mangle]
pub extern "C" fn stage_mtf(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    unsafe { set_output(mtf::encode(data)) };
    0
}

#[no_mangle]
pub extern "C" fn stage_sa(in_ptr: *const u8, in_len: usize) -> i32 {
    let data = input(in_ptr, in_len);
    let sa = bwt::rotation_order(data);
    let mut bytes = Vec::with_capacity(sa.len() * 4);
    for v in sa {
        bytes.extend_from_slice(&(v as u32).to_le_bytes());
    }
    unsafe { set_output(bytes) };
    0
}
