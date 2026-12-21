"""Folder choices persist without moving existing music or accepting invalid paths."""
import json
from pathlib import Path

import pytest

import app as api
import download_song as ds


@pytest.fixture
def settings_client(tmp_path, monkeypatch):
    monkeypatch.setattr(api, '__file__', str(tmp_path / 'app.py'))
    monkeypatch.setattr(ds, '__file__', str(tmp_path / 'download_song.py'))
    monkeypatch.setattr(ds, '_CONFIG_CACHE', None)
    monkeypatch.setattr(api, 'JOBS', {})
    return api.app.test_client(), tmp_path


def test_switch_persists_and_preserves_other_settings(settings_client):
    client, root = settings_client
    songs = root / 'My Songs'
    songs.mkdir()
    track = songs / 'existing.mp3'
    track.write_bytes(b'existing audio')
    (root / 'config.json').write_text(json.dumps({'auto_lyrics': False, 'lyrics_dir': 'old'}))
    ds.load_config()
    response = client.post('/api/settings/music-folder', json={'music_dir': str(songs)})
    assert response.status_code == 200
    assert ds.get_dirs()['music'] == str(songs)
    assert Path(ds.get_dirs()['lyrics']) == songs / '.lyrics'
    assert track.read_bytes() == b'existing audio'
    saved = json.loads((root / 'config.json').read_text())
    assert saved['auto_lyrics'] is False
    ds._CONFIG_CACHE = None
    assert client.get('/api/settings/music-folder').json['music_dir'] == str(songs)


@pytest.mark.parametrize('folder', [None, 7, '', 'relative/path', 'Z:/does-not-exist', 'bad\npath'])
def test_invalid_folder_does_not_write_config(settings_client, folder):
    client, root = settings_client
    assert client.post('/api/settings/music-folder', json={'music_dir': folder}).status_code == 400
    assert not (root / 'config.json').exists()


def test_running_download_blocks_switch(settings_client):
    client, root = settings_client
    api.JOBS['busy'] = {'status': 'running'}
    assert client.post('/api/settings/music-folder', json={'music_dir': str(root)}).status_code == 409
    assert not (root / 'config.json').exists()


def test_broken_config_is_not_overwritten(settings_client):
    client, root = settings_client
    config = root / 'config.json'
    config.write_text('{broken')
    assert client.post('/api/settings/music-folder', json={'music_dir': str(root)}).status_code == 400
    assert config.read_text() == '{broken'
