"""Export exact Flutter MaterialIcons outlines; requires fonttools==4.60.1.
Usage: python scripts/export-flutter-icons.py /path/to/flutter
https://fonttools.readthedocs.io/en/latest/pens/svgPathPen.html
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

sdk = Path(sys.argv[1])
root = Path(__file__).resolve().parent.parent
symbols = {
    'home':'home','homeOutline':'home_outlined','timeline':'timeline',
    'favorite':'favorite','favoriteOutline':'favorite_outlined',
    'navSettings':'settings','navSettingsOutline':'settings_outlined',
    'chevronDown':'keyboard_arrow_down','chevronRight':'chevron_right_rounded',
    'settings':'settings_rounded','tune':'tune_rounded','download':'download_rounded',
    'cloud':'cloud_sync_rounded','palette':'palette_rounded','subtitles':'subtitles_rounded',
    'folder':'cleaning_services_rounded','info':'info_outline_rounded','network':'language_rounded',
    'update':'system_update_alt_rounded','keyboard':'keyboard_rounded','back':'arrow_back',
    'arrowRight':'arrow_forward_rounded','calendar':'calendar_month_rounded','collection':'video_library_rounded',
    'extension':'extension_rounded','history':'history_rounded','fullscreen':'fullscreen_rounded',
    'pause':'pause_rounded','play':'play_arrow_rounded','playCircle':'play_circle_rounded',
    'profile':'person_rounded','smile':'sentiment_satisfied_alt_rounded','forward':'fast_forward_rounded',
    'rewind':'fast_rewind_rounded','search':'search','sparkles':'auto_awesome_rounded',
    'close':'close_rounded','more':'more_horiz_rounded','add':'add_rounded','checklist':'checklist_rounded',
    'delete':'delete_outline_rounded','share':'ios_share_rounded','edit':'edit_note_rounded',
    'drag':'drag_indicator_rounded','check':'check_rounded','repository':'travel_explore_rounded',
    'clipboard':'content_paste_rounded','file':'file_open_outlined','sync':'sync_rounded',
    'addCircle':'add_circle_outline_rounded','arrowUp':'arrow_upward',
    'cloudOff':'cloud_off_rounded','refresh':'refresh_rounded','warning':'warning_amber_rounded',
    'historyPlain':'history','image':'image_rounded','wavingHand':'waving_hand_rounded',
    'backIos':'arrow_back_ios_new_rounded','displaySettings':'display_settings_rounded','downloading':'downloading_rounded','pages':'pages_rounded','cloudPlain':'cloud_rounded','updatePlain':'update_rounded','storagePlain':'storage_rounded','keyPlain':'vpn_key_rounded',
    'split':'call_split_rounded','folderPlain':'folder_rounded','memory':'memory_rounded','headphones':'headphones_rounded','block':'block_rounded','animation':'animation_rounded','gestureVertical':'swipe_vertical_rounded','visibilityOff':'visibility_off_rounded','errorOutline':'error_outline_rounded','bug':'bug_report_rounded','receipt':'receipt_long_rounded','speed':'speed_rounded','swap':'swap_horiz_rounded',
    'arrowDropDown':'arrow_drop_down_rounded','darkMode':'dark_mode_rounded','colorize':'colorize_rounded','font':'font_download_rounded','contrast':'contrast_rounded','fps':'sixty_fps_rounded','agenda':'view_agenda_rounded','star':'star_rounded',
    'homeRounded':'home_rounded',
    'imageOutline':'image_outlined','clearAll':'clear_all','copyPlain':'copy',
    'collectionOutline':'video_library_outlined','playerBack':'arrow_back_rounded','moreVert':'more_vert_rounded','fullscreenExit':'fullscreen_exit_rounded','myLocation':'my_location_rounded','keyboardUp':'keyboard_arrow_up_rounded','developerBoard':'developer_board_rounded','tv':'tv_rounded','dataSaver':'data_saver_on_rounded','dataUsage':'data_usage_rounded','graphicEq':'graphic_eq_rounded',
    'playlistPlay':'playlist_play_rounded','pip':'picture_in_picture_alt_rounded','skipNext':'skip_next_rounded','timer':'timer_rounded','aspectRatio':'aspect_ratio_rounded','restore':'settings_backup_restore_rounded',
    'favoriteBorder':'favorite_border','pendingActions':'pending_actions','donePlain':'done','heartBroken':'heart_broken','starPlain':'star',
    'liveTv':'live_tv_rounded','gamepad':'sports_esports_rounded','forum':'forum_rounded','translate':'translate_rounded','cropFree':'crop_free_rounded','lineSpacing':'format_line_spacing_rounded','alignTop':'vertical_align_top_rounded','alignBottom':'vertical_align_bottom_rounded','layers':'layers_rounded','filter':'filter_alt_rounded','filterOff':'filter_alt_off_rounded','pauseOutline':'pause_circle_outline_rounded','borderColor':'border_color_rounded','lineWeight':'line_weight_rounded','formatSize':'format_size_rounded','formatBold':'format_bold_rounded','opacity':'opacity_rounded',
    'expandMore':'expand_more_rounded','unfoldLess':'unfold_less_rounded','verifiedUser':'verified_user_outlined','deleteSolid':'delete',
    'description':'description_outlined','public':'public_rounded','sort':'sort_rounded','searchOff':'search_off_rounded',
}
source = (sdk/'packages/flutter/lib/src/material/icons.dart').read_text()
font_path = sdk/'bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf'
font = TTFont(font_path)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
scale = 24/font['head'].unitsPerEm
paths = {}
codepoints = {}
for name, symbol in symbols.items():
    match = re.search(r'static const IconData '+symbol+r'\s*=\s*IconData\(\s*(0x[0-9a-f]+)', source)
    if not match:
        raise ValueError(symbol)
    code = int(match.group(1),16)
    pen = SVGPathPen(glyphs, ntos=lambda n: format(n,'.6f').rstrip('0').rstrip('.') if isinstance(n,float) else str(n))
    glyphs[cmap[code]].draw(TransformPen(pen, (scale,0,0,-scale,0,24)))
    paths[name] = pen.getCommands()
    codepoints[name] = {'symbol':symbol,'codepoint':hex(code),'glyph':cmap[code]}
(root/'src/content/material-icons.ts').write_text('// Exact outlines from Flutter 3.47.8 MaterialIcons. See scripts/export-flutter-icons.py and assets/fonts/MaterialIcons-LICENSE.txt.\nexport const materialIconPaths = '+json.dumps(paths,ensure_ascii=False,indent=2)+' as const;\n')
evidence=root/'.htyf-migration/evidence/flutter-reference/icon-codepoints.json'
evidence.write_text(json.dumps({'fontSha256':hashlib.sha256(font_path.read_bytes()).hexdigest(),'icons':codepoints},ensure_ascii=False,indent=2))
print(f'Exported {len(paths)} source icon outlines')
