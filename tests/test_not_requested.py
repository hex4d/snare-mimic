"""頼まれていない挙動の案。実装はしない。依頼が出たら xfail を外して実装する。"""
import pytest


@pytest.mark.xfail(reason="not requested", strict=True)
def test_manual_latency_offset():
    """タイトル等で、音の遅れ（Bluetooth イヤホンなど）を手で合わせる調整を持つ。"""
    raise NotImplementedError
