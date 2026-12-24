use std::time::{Duration, Instant};

use crate::{Error, Result};

const POLL: Duration = Duration::from_millis(50);

/// A quit that was asked for. Waiting blocks, so do it away from the main thread.
#[derive(Debug)]
#[must_use]
pub struct PendingQuit {
    pids: Vec<libc::pid_t>,
}

impl PendingQuit {
    pub const TIMEOUT: Duration = Duration::from_secs(5);

    pub(crate) fn new(pids: Vec<libc::pid_t>) -> Self {
        Self { pids }
    }

    pub fn wait(self, timeout: Duration) -> Result<()> {
        let deadline = Instant::now() + timeout;
        while self.pids.iter().any(|pid| is_alive(*pid)) {
            if Instant::now() >= deadline {
                return Err(Error::StillRunning);
            }
            std::thread::sleep(POLL);
        }
        Ok(())
    }
}

fn is_alive(pid: libc::pid_t) -> bool {
    let sent = unsafe { libc::kill(pid, 0) } == 0;
    sent || std::io::Error::last_os_error().raw_os_error() != Some(libc::ESRCH)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn sleeper(seconds: &str) -> libc::pid_t {
        let mut child = Command::new("/bin/sleep").arg(seconds).spawn().unwrap();
        let pid = child.id() as libc::pid_t;
        std::thread::spawn(move || child.wait());
        pid
    }

    #[test]
    fn reports_an_app_that_stays_open() {
        let pid = sleeper("30");
        let result = PendingQuit::new(vec![pid]).wait(Duration::from_millis(200));
        unsafe { libc::kill(pid, libc::SIGKILL) };
        assert_eq!(result, Err(Error::StillRunning));
    }

    #[test]
    fn succeeds_once_every_process_is_gone() {
        let pids = vec![sleeper("0"), sleeper("0.3")];
        assert_eq!(PendingQuit::new(pids).wait(Duration::from_secs(5)), Ok(()));
    }

    #[test]
    fn succeeds_when_nothing_was_running() {
        assert_eq!(PendingQuit::new(vec![]).wait(Duration::ZERO), Ok(()));
    }
}
