use std::path::Path;

use objc2::runtime::AnyObject;
use objc2::AnyThread;
use objc2_app_kit::{
    NSBitmapImageFileType, NSBitmapImageRep, NSDeviceRGBColorSpace, NSGraphicsContext, NSWorkspace,
};
use objc2_foundation::{NSDictionary, NSPoint, NSRect, NSSize, NSString};

use crate::{Error, Result};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum IconSize {
    Grid,
    Dock,
}

impl IconSize {
    pub fn pixels(self) -> usize {
        match self {
            IconSize::Grid => 128,
            IconSize::Dock => 384,
        }
    }

    pub fn from_pixels(pixels: usize) -> Option<Self> {
        [IconSize::Grid, IconSize::Dock].into_iter().find(|size| size.pixels() == pixels)
    }
}

#[derive(Debug, Clone)]
pub struct Icon {
    pub png: Vec<u8>,
    pub hash: String,
}

pub(crate) fn render(path: &Path, size: IconSize) -> Result<Vec<u8>> {
    let pixels = size.pixels();
    let failed = |what: &str| Error::Failed(format!("could not {what} the icon"));
    let image = NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(&path.to_string_lossy()));

    let bitmap = unsafe {
        NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
            NSBitmapImageRep::alloc(),
            std::ptr::null_mut(),
            pixels as isize,
            pixels as isize,
            8,
            4,
            true,
            false,
            NSDeviceRGBColorSpace,
            0,
            0,
        )
    }
    .ok_or_else(|| failed("allocate"))?;
    let context =
        NSGraphicsContext::graphicsContextWithBitmapImageRep(&bitmap).ok_or_else(|| failed("draw"))?;

    NSGraphicsContext::saveGraphicsState_class();
    NSGraphicsContext::setCurrentContext(Some(&context));
    let side = pixels as f64;
    image.drawInRect(NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(side, side)));
    context.flushGraphics();
    NSGraphicsContext::restoreGraphicsState_class();

    let options = NSDictionary::<NSString, AnyObject>::new();
    let png = unsafe { bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &options) };
    Ok(png.ok_or_else(|| failed("encode"))?.to_vec())
}
