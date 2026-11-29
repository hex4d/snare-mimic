"""頼まれていない挙動の案。実装はしない。依頼が出たら xfail を外して実装する。"""
import pytest


@pytest.mark.xfail(reason="not requested", strict=True)
def test_manual_latency_offset():
    """タイトル等で、音の遅れ（Bluetooth イヤホンなど）を手で合わせる調整を持つ。"""
    raise NotImplementedError


@pytest.mark.xfail(reason="not requested", strict=True)
def test_story_intro_can_be_replayed_from_title():
    """導入をタイトルから見直すボタン（既読後に導入をもう一度見る）。"""
    raise AssertionError("not implemented")


@pytest.mark.xfail(reason="not requested", strict=True)
def test_crowd_reaction_has_its_own_sound():
    """客席の歓声・拍手の音を鳴らす（いまはスネアと曲だけ）。"""
    raise AssertionError("not implemented")


@pytest.mark.xfail(reason="not requested", strict=True)
def test_stage_line_repeats_on_every_clear():
    """2回目以降のクリアでもステージの一言を結果に出す（案では初クリアのときだけ）。"""
    raise AssertionError("not implemented")


@pytest.mark.xfail(reason="not requested", strict=True)
def test_extra_tap_returns_sound_matching_judgement():
    """判定が EXTRA（loose の外）の打では、返る音も判定にそろえる（いまは 120 ms の窓で近い打の音が返る）。"""
    raise AssertionError("not implemented")
