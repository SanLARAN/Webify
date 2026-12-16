use crate::{App, send};
use anyhow::Result;
use serde_json::json;
use webview2_com::{Microsoft::Web::WebView2::Win32::*, TrySuspendCompletedHandler};
use windows::core::Interface;
use wry::WebViewExtWindows;

impl App {
    pub fn tab_power(&self, id: u64, sleep: bool, token: u64) -> Result<()> {
        let Some(view) = self.pages.get(&id) else {
            return Ok(());
        };
        unsafe {
            let web = view.webview();
            let power = web.cast::<ICoreWebView2_3>()?;
            if !sleep {
                power.Resume()?;
                return Ok(());
            }
            // Recheck audio and visibility in the host, immediately before
            // calling the asynchronous API. WebView2 may still decline.
            let mut sound = Default::default();
            web.cast::<ICoreWebView2_8>()?
                .IsDocumentPlayingAudio(&mut sound)?;
            let p = self.proxy.clone();
            let result = move |sleeping: bool| {
                send(
                    &p,
                    json!({"event":"slept","id":id,"token":token,"sleeping":sleeping}),
                )
            };
            if id == self.active
                || self.tools.peer == Some(id)
                || self.fullscreen == Some(id)
                || sound.as_bool()
                || self.downloads.busy(id)
            {
                result(false);
                return Ok(());
            }
            power.TrySuspend(&TrySuspendCompletedHandler::create(Box::new(
                move |status, ok| {
                    result(status.is_ok() && ok);
                    Ok(())
                },
            )))?;
        }
        Ok(())
    }
}
