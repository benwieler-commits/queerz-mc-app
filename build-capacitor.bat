@echo off
REM Windows batch file to prepare files for Capacitor

REM Create www directory if it doesn't exist
if not exist www mkdir www

REM Copy all necessary files
copy index.html www\
copy app.js www\
copy styles.css www\
copy manifest.json www\
copy service-worker.js www\
xcopy /E /I /Y icons www\icons
copy firebase-config.js www\
copy table-session.js www\
copy firebase-broadcast.js www\
copy campaign-manager-mc.js www\
copy quick-awards.js www\
copy music-cue.js www\
copy sound.js www\
copy stage.js www\
copy arc.js www\
copy dashboard.js www\
copy desk.js www\
copy downtime.js www\
copy encounters.js www\
copy round.js www\
copy rulings.js www\
copy weakness.js www\
xcopy shared www\shared\ /E /I /Y

REM Copy optional directories
if exist campaigns xcopy /E /I /Y campaigns www\campaigns
if exist images xcopy /E /I /Y images www\images
if exist music xcopy /E /I /Y music www\music

echo Build complete! Files copied to www/
pause
