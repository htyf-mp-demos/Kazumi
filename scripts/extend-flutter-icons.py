"""Extend existing exact outlines using named glyphs in the verified source font.
PYTHONPATH=.htyf/vendor-reference/python-fonttools python3 scripts/extend-flutter-icons.py FONT
The font hash must match the previously exported Flutter SDK font.
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

root = Path(__file__).resolve().parent.parent
font_path = Path(sys.argv[1])
evidence_path = root / '.htyf-migration/evidence/flutter-reference/icon-codepoints.json'
evidence = json.loads(evidence_path.read_text())
assert hashlib.sha256(font_path.read_bytes()).hexdigest() == evidence['fontSha256']
font = TTFont(font_path)
cmap = font.getBestCmap()
glyphs = font.getGlyphSet()
scale = 24 / font['head'].unitsPerEm
target = root / 'src/content/material-icons.ts'
old = target.read_text()
payload = old[old.index('{'):old.rindex('}')+1]
try:
    paths = json.loads(payload)
except json.JSONDecodeError:
    # Prettier emits TS identifier keys/single quotes. These generated SVG
    # literals contain path commands only; parse literals without eval.
    paths = {name: path for name, _, path in re.findall(r'''(?m)^  ["']?(\w+)["']?:\s*(['"])(.*?)\2,?\s*$''', payload)}
    assert len(paths) == len(evidence['icons']), 'Unrecognized generated icon record'
for name, entry in {
    'people': 'people_alt_rounded',
    'groups': 'groups_rounded',
    'accountTree': 'account_tree_rounded',
    'chatOutline': 'chat_bubble_outline_rounded',
    'personOutline': 'person_outline_rounded',
    'zoomIn': 'zoom_in_rounded',
    'forumOutline': 'forum_outlined',
    'brokenImageOutline': 'broken_image_outlined',
    'closePlain': ('close', 'close_baseline'),
    'editNote': 'edit_note_rounded',
    'restartAlt': 'restart_alt_rounded',
    'expandLess': 'expand_less_rounded',
    'editOutline': 'edit_outlined',
    'movieOutline': 'movie_outlined',
    'deleteSweep': 'delete_sweep_outlined',
    'submenuArrow': ('arrow_right', 'arrow_right_baseline'),
    'moreVert': ('more_vert', 'more_vert_baseline'),
    'downloadExpand': ('expand_more', 'expand_more_baseline'),
    'playCircleOutline': ('play_circle_outline', 'play_circle_outline_baseline'),
    'errorOutline': 'error_outline_rounded',
    'schedule': 'schedule_rounded',
    'priorityHigh': ('priority_high', 'priority_high_baseline'),
    'deletePlain': ('delete_outline', 'delete_outline_baseline'),
    'downloadDone': 'download_done_rounded',
    'checkCircle': 'check_circle_rounded',
    'scienceOutline': 'science_outlined',
    'videoLibraryOutline': 'video_library_outlined',
    'stopRounded': 'stop_rounded',
    'codePlain': ('code', 'code_baseline'),
    'keyboardArrowUp': ('keyboard_arrow_up', 'keyboard_arrow_up_baseline'),
    'warningAmberOutline': 'warning_amber_outlined',
    'errorOutlinePlain': ('error_outline', 'error_outline_baseline'),
    'copyRounded': ('copy_rounded', 'content_copy_rounded'),
    'eventAvailable': 'event_available_rounded',
    'bookmark': 'bookmark_rounded',
    'imageSearch': 'image_search_rounded',
    'northWest': 'north_west_rounded',
    'visibilityOutline': 'visibility_outlined',
    'dateRangeOutline': 'date_range_outlined',
    'keyboardArrowDownRounded': 'keyboard_arrow_down_rounded',
    'expandMorePlain': ('expand_more', 'expand_more_baseline'),
    'accountCircleOutline': 'account_circle_outlined',
    'visibilityRounded': 'visibility_rounded',
    'openInNewRounded': 'open_in_new_rounded',
    'checkCircleOutlineRounded': 'check_circle_outline_rounded',
    'devicesRounded': 'devices_rounded',
    'dnsRounded': 'dns_rounded',
    'cloudDoneRounded': 'cloud_done_rounded',
    'linkOffRounded': 'link_off_rounded',
    'favoriteRounded': 'favorite_rounded',
    'arrowDropDownPlain': ('arrow_drop_down', 'arrow_drop_down_baseline'),
    'calendarTodayPlain': ('calendar_today', 'calendar_today_baseline'),
    'helpOutlineRounded': 'help_outline_rounded',
    'photoLibraryOutline': 'photo_library_outlined',
    'pasteRounded': 'content_paste_rounded',
    'pasteGoRounded': 'content_paste_go_rounded',
    'addPhotoOutline': 'add_photo_alternate_outlined',
    'arrowOutwardRounded': 'arrow_outward_rounded',
    'linkRounded': 'link_rounded',
    'wifiOffRounded': 'wifi_off_rounded',
    'altRouteRounded': 'alt_route_rounded',
    'gridViewRounded': 'grid_view_rounded',
    'viewListRounded': 'view_list_rounded',
    'bookmarksRounded': 'bookmarks_rounded',
    'cloudUploadRounded': 'cloud_upload_rounded',
    'syncProblemRounded': 'sync_problem_rounded',
    'doneAllRounded': 'done_all_rounded',
    'removeCircleOutlineRounded': 'remove_circle_outline_rounded',
    'arrowUpwardRounded': 'arrow_upward_rounded',
    'arrowDownwardRounded': 'arrow_downward_rounded',
    'videocamOffOutlined': 'videocam_off_outlined',
}.items():
    symbol, glyph_name = (entry, entry) if isinstance(entry, str) else entry
    codes = [code for code, glyph in cmap.items() if glyph == glyph_name]
    assert len(codes) == 1, (symbol, codes)
    pen = SVGPathPen(glyphs, ntos=lambda n: format(n, '.6f').rstrip('0').rstrip('.') if isinstance(n, float) else str(n))
    glyphs[glyph_name].draw(TransformPen(pen, (scale, 0, 0, -scale, 0, 24)))
    paths[name] = pen.getCommands()
    evidence['icons'][name] = {'symbol': symbol, 'codepoint': hex(codes[0]), 'glyph': glyph_name}
target.write_text(old[:old.index('export const')] + 'export const materialIconPaths = ' + json.dumps(paths, ensure_ascii=False, indent=2) + ' as const;\n')
evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n')
print(f'Exported {len(paths)} verified source outlines')
