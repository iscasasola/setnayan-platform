-- Setnayan Countdown: a folder of photos becomes a silent 5:00 countdown video.
-- Built by make_app.sh; the renderer and fonts live in the app's Resources.

property appTitle : "Setnayan Countdown"

on run
	try
		set photoFolder to choose folder with prompt "Choose the folder with the photos (up to 60)."
	on error number -128
		return
	end try
	makeVideos(photoFolder)
end run

on open dropped
	set photoFolder to item 1 of dropped
	if (POSIX path of photoFolder) does not end with "/" then
		display dialog "Drop a folder of photos onto the app, not a single file." with title appTitle buttons {"OK"} default button "OK" with icon caution
		return
	end if
	makeVideos(photoFolder)
end open

on makeVideos(photoFolder)
	set folderPath to POSIX path of photoFolder
	try
		set namesReply to display dialog "The couple's names, as they appear at the end of the video:" default answer "" with title appTitle buttons {"Cancel", "Next"} default button "Next" cancel button "Cancel"
	on error number -128
		return
	end try
	set coupleNames to text returned of namesReply

	set allShapes to {"16:9 — LED wall or TV", "4:3 — projector", "9:16 — portrait screen"}
	set picked to choose from list allShapes with title appTitle with prompt "Which screens will play it?" default items allShapes with multiple selections allowed
	if picked is false then return
	set shapeArg to ""
	repeat with c in picked
		set c to c as text
		if c starts with "16:9" then set shapeArg to shapeArg & "16x9,"
		if c starts with "4:3" then set shapeArg to shapeArg & "4x3,"
		if c starts with "9:16" then set shapeArg to shapeArg & "9x16,"
	end repeat

	set stamp to do shell script "date +%Y-%m-%d-%H%M"
	set outDir to (POSIX path of (path to desktop folder)) & "Countdown " & stamp
	set res to (POSIX path of (path to me)) & "Contents/Resources/"

	set outcome to renderWith(res, folderPath, coupleNames, shapeArg, outDir)
	set statusKind to item 1 of outcome
	if statusKind is "done" then
		set answer to display dialog "Your countdown is ready — " & (item 2 of outcome) & "." & return & return & "The videos are in “" & (do shell script "basename " & quoted form of outDir) & "” on your Desktop. They are silent, so the DJ's music plays over them." with title appTitle buttons {"Done", "Show in Finder"} default button "Show in Finder"
		if button returned of answer is "Show in Finder" then do shell script "open " & quoted form of outDir
	else if statusKind is "error" then
		display dialog "The video could not be made:" & return & return & (item 2 of outcome) with title appTitle buttons {"OK"} default button "OK" with icon stop
	end if
end makeVideos

-- Runs the renderer in the background and follows its progress file.
-- Returns {"done", note} · {"error", message} · {"stopped", ""}.
on renderWith(res, folderPath, coupleNames, shapeArg, outDir)
	set progFile to do shell script "mktemp -t setnayan-countdown"
	set logFile to progFile & ".log"
	set cmd to "/usr/bin/python3 " & quoted form of (res & "render_countdown.py") & " --photos " & quoted form of folderPath & " --names " & quoted form of coupleNames & " --shapes " & shapeArg & " --out " & quoted form of outDir & " --progress " & quoted form of progFile
	set pid to do shell script cmd & " > " & quoted form of logFile & " 2>&1 & echo $!"
	-- keep the Mac awake until the renderer exits (closing the lid on battery still sleeps it)
	do shell script "/usr/bin/caffeinate -i -s -w " & pid & " > /dev/null 2>&1 &"

	set progress total steps to 100
	set progress completed steps to 0
	set progress description to "Making your countdown video"
	set progress additional description to "Reading the photos…"

	try
		repeat
			delay 1
			set stat to do shell script "cat " & quoted form of progFile & " 2>/dev/null || true"
			if stat is not "" then
				set AppleScript's text item delimiters to "|"
				set parts to text items of stat
				set AppleScript's text item delimiters to ""
				set statusKind to item 2 of parts
				if statusKind is "done" then
					set progress completed steps to 100
					do shell script "rm -f " & quoted form of progFile & " " & quoted form of logFile
					return {"done", item 4 of parts}
				else if statusKind is "error" then
					do shell script "rm -f " & quoted form of progFile
					return {"error", item 3 of parts}
				else
					set progress completed steps to (item 1 of parts) as integer
					set progress additional description to statusKind
				end if
			end if
			-- the renderer stopped without saying why
			if (do shell script "kill -0 " & pid & " 2>/dev/null && echo up || echo gone") is "gone" then
				set stat to do shell script "cat " & quoted form of progFile & " 2>/dev/null || true"
				if stat does not contain "|done|" and stat does not contain "|error|" then
					return {"error", "It stopped before it finished." & return & (do shell script "tail -5 " & quoted form of logFile & " 2>/dev/null || true")}
				end if
			end if
		end repeat
	on error errMsg number errNum
		if errNum is -128 then
			-- Stop was pressed: end the renderer and its ffmpeg (children of this pid only)
			do shell script "pkill -P " & pid & " 2>/dev/null; kill " & pid & " 2>/dev/null; true"
			return {"stopped", ""}
		end if
		error errMsg number errNum
	end try
end renderWith
