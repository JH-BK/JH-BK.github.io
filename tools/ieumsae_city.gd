extends SceneTree
## Poster art for Ieumsae: the city at the end of a game, with the result box put away, zoomed and
## framed so an open portal (drawn as a black hole) sits beside the city. Same game as the store's
## "end of game" screenshots (seed 4242, greedy play), with the interface hidden.
## Runs inside the Ieumsae Godot project (a window opens for a few seconds):
##
##   Godot --path ~/Source/projects/ieumsae/godot --resolution 1080x1920 \
##     --script /path/to/tools/ieumsae_city.gd -- --out=DIR
##
## writes DIR/city-<zoom>.png for a few zoom levels; make_posters.mjs reads the chosen one from
## tools/src/ieumsae-city.png.

var board
var out := "."


func _initialize() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
	seed(11)
	board = load("res://main.tscn").instantiate()
	board.keep_best = false
	root.add_child(board)
	_run.call_deferred()


func shot(name: String) -> void:
	await create_timer(.6).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])
	print("SHOT ", name)


func _run() -> void:
	root.borderless = true
	root.position = Vector2i.ZERO
	root.size = Vector2i(1080, 1920)
	await create_timer(2.2).timeout
	if board.title:
		board.start_game()
	await create_timer(.6).timeout
	var st = Logic.new_game(4242)
	while st.over == "" and st.turn < 40:
		var w: String = Logic.white_move(st)
		if w != "":
			Logic.play_white(st, w)
			continue
		var bm := -1
		var mv := []
		for k in Logic.frontier(st):
			for sl in st.hand.size():
				for r in 6:
					var j: int = Logic.counts(st.cells, k, Logic.rotate(st.hand[sl], r)).join
					if j > bm:
						bm = j
						mv = [sl, r, k]
		if mv.is_empty():
			break
		Logic.play(st, mv[0], mv[1], mv[2])
	if st.over == "":
		st.over = "stack"
	board.st = st
	board.rots = [0, 0, 0]
	board.refresh(true)
	board.cam.snap = true
	board._game_over()
	await create_timer(1.5).timeout
	# nothing but the board: the result box put away without entering explore mode, whose hint
	# line and tile button would show
	board.ui.over.visible = false
	await create_timer(1.0).timeout
	# lean the view toward the first open portal so the black hole and the city share the frame
	var lean := Vector2.ZERO
	if board.f_portals.size() > 0:
		var c: Dictionary = board.cam_target()
		var p: Vector2 = board.world_of(board.f_portals[0])
		lean = (p - Vector2(c.x, c.y)) * .5
	for z in [1.2, 1.4, 1.6]:
		board.view_zoom = z
		board.pan = lean
		board.cam.snap = true
		await create_timer(1.2).timeout
		await shot("city-%d" % int(z * 10))
	quit()
