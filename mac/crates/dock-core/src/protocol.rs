use std::io::{self, Read, Write};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::{AppInfo, AppState, Error};

pub const MAX_HELLO: usize = 1024;
pub const MAX_FRAME: usize = 1024 * 1024;

#[derive(Debug, Serialize, Deserialize)]
pub struct Hello {
    pub v: u32,
    pub id: String,
    pub nonce: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(test, derive(Serialize))]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum FromPhone {
    Ready { name: String },
    ListApps { request_id: u64 },
    GetIcon { request_id: u64, id: String, size: usize },
    Open { request_id: u64, id: String },
    Hide { request_id: u64, id: String },
    Quit { request_id: u64, id: String },
    ForceQuit { request_id: u64, id: String },
    Ping,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(test, derive(Deserialize))]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum ToPhone {
    Ready { name: String },
    Apps { request_id: u64, apps: Vec<AppRecord> },
    Icon { request_id: u64, id: String, size: usize, hash: String, png: String },
    State(StateRecord),
    Result { request_id: u64, ok: bool, error: Option<String> },
    Pong,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(test, derive(Deserialize))]
#[serde(rename_all = "camelCase")]
pub struct AppRecord {
    pub name: String,
    pub icon_hash: String,
    pub can_quit: bool,
    #[serde(flatten)]
    pub state: StateRecord,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(test, derive(Deserialize))]
#[serde(rename_all = "camelCase")]
pub struct StateRecord {
    pub id: String,
    pub running: bool,
    pub active: bool,
    pub hidden: bool,
    pub last_used: Option<u64>,
}

impl From<AppState> for StateRecord {
    fn from(state: AppState) -> Self {
        let millis =
            |time: SystemTime| time.duration_since(UNIX_EPOCH).map_or(0, |time| time.as_millis() as u64);
        Self {
            id: state.id,
            running: state.running,
            active: state.active,
            hidden: state.hidden,
            last_used: state.last_used.map(millis),
        }
    }
}

impl From<AppInfo> for AppRecord {
    fn from(app: AppInfo) -> Self {
        Self { name: app.name, icon_hash: app.icon_hash, can_quit: app.can_quit, state: app.state.into() }
    }
}

impl ToPhone {
    pub fn result(request_id: u64, result: crate::Result<()>) -> Self {
        let error = result.err().map(|error| {
            match error {
                Error::NotFound => "notFound",
                Error::StillRunning => "stillRunning",
                Error::NotAllowed => "notAllowed",
                Error::Failed(_) => "failed",
            }
            .to_string()
        });
        Self::Result { request_id, ok: error.is_none(), error }
    }
}

pub fn write_frame(stream: &mut impl Write, bytes: &[u8]) -> io::Result<()> {
    let mut frame = Vec::with_capacity(4 + bytes.len());
    frame.extend_from_slice(&(bytes.len() as u32).to_be_bytes());
    frame.extend_from_slice(bytes);
    stream.write_all(&frame)
}

pub fn read_frame(stream: &mut impl Read, limit: usize) -> io::Result<Vec<u8>> {
    let mut length = [0; 4];
    stream.read_exact(&mut length)?;
    let length = u32::from_be_bytes(length) as usize;
    if length > limit {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "frame too long"));
    }
    let mut bytes = vec![0; length];
    stream.read_exact(&mut bytes)?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_survive_a_round_trip_and_long_ones_are_refused() {
        let mut bytes = Vec::new();
        write_frame(&mut bytes, b"hello").unwrap();
        assert_eq!(read_frame(&mut bytes.as_slice(), 5).unwrap(), b"hello");
        assert!(read_frame(&mut bytes.as_slice(), 4).is_err());
    }

    #[test]
    fn messages_use_the_documented_names() {
        let request: FromPhone =
            serde_json::from_str(r#"{"type":"forceQuit","requestId":4,"id":"a.b"}"#).unwrap();
        assert!(matches!(request, FromPhone::ForceQuit { request_id: 4, id } if id == "a.b"));
        assert_eq!(
            serde_json::to_string(&ToPhone::result(4, Err(Error::StillRunning))).unwrap(),
            r#"{"type":"result","requestId":4,"ok":false,"error":"stillRunning"}"#
        );
        let state =
            StateRecord { id: "a.b".into(), running: true, active: false, hidden: false, last_used: Some(5) };
        assert_eq!(
            serde_json::to_string(&ToPhone::State(state)).unwrap(),
            r#"{"type":"state","id":"a.b","running":true,"active":false,"hidden":false,"lastUsed":5}"#
        );
    }

    #[test]
    fn unknown_requests_are_refused() {
        assert!(serde_json::from_str::<FromPhone>(r#"{"type":"run","command":"ls"}"#).is_err());
    }
}
