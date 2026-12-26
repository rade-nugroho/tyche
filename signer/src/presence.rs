//! Asks the system whether the owner is at the computer: Touch ID or the password on macOS, Windows Hello on Windows.
//! The system draws this question and says in it what gets signed, so a window laid over this app can't hide it.
// shortcut: the key itself is not locked to the answer, only this app is. That takes a build signed by Apple.
use tauri::WebviewWindow;

/// `what` ends the sentence "Treasury Signer is trying to …".
pub async fn confirm(window: &WebviewWindow, what: String) -> Result<(), String> {
    #[cfg(windows)]
    let window = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    #[cfg(not(windows))]
    let window = { let _ = window; 0 };
    tauri::async_runtime::spawn_blocking(move || ask(window, &what))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|why| format!("Nothing was signed or shown. {why}"))
}

#[cfg(target_os = "macos")]
fn ask(_: isize, what: &str) -> Result<(), String> {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSError, NSString};
    use objc2_local_authentication::{LAContext, LAPolicy};

    let (tell, answer) = std::sync::mpsc::channel();
    let reply = RcBlock::new(move |is_owner: Bool, error: *mut NSError| {
        let why = unsafe { error.as_ref() }.map(|e| e.localizedDescription().to_string());
        let _ = tell.send(if is_owner.as_bool() { Ok(()) } else { Err(why.unwrap_or_default()) });
    });
    unsafe {
        LAContext::new().evaluatePolicy_localizedReason_reply(
            LAPolicy::DeviceOwnerAuthentication,
            &NSString::from_str(what),
            &reply,
        );
    }
    answer.recv().map_err(|e| e.to_string())?
}

#[cfg(windows)]
fn ask(window: isize, what: &str) -> Result<(), String> {
    use windows::{
        Security::Credentials::UI::{UserConsentVerificationResult as Answer, UserConsentVerifier},
        Win32::{Foundation::HWND, System::WinRT::IUserConsentVerifierInterop},
        core::{HSTRING, factory},
    };
    use windows_future::IAsyncOperation;

    let answer = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()
        .and_then(|hello| unsafe {
            hello.RequestVerificationForWindowAsync::<IAsyncOperation<Answer>>(HWND(window as _), &HSTRING::from(what))
        })
        .and_then(|asked| asked.join())
        .map_err(|e| e.message())?;
    match answer {
        Answer::Verified => Ok(()),
        Answer::Canceled => Err("You cancelled it.".into()),
        Answer::DeviceNotPresent | Answer::NotConfiguredForUser => Err("Set up Windows Hello first. A PIN is enough.".into()),
        _ => Err("Windows Hello did not recognize you.".into()),
    }
}

/// The app is not made for other systems. Without this it would not build there.
#[cfg(not(any(windows, target_os = "macos")))]
fn ask(_: isize, _: &str) -> Result<(), String> {
    Ok(())
}
