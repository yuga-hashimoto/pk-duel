#!/usr/bin/env bash
# Cuts the recordings listed in docs/SOUNDS.md into the files of public/audio. Needs ffmpeg.
#   scripts/sounds.sh <folder with whistle.wav murmur.wav applause.ogg cheer.mp3 reactions.mp3>
set -euo pipefail
src="${1:?folder with the downloaded originals}"
out="$(cd "$(dirname "$0")/.." && pwd)/public/audio"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out"

ff() { ffmpeg -v error -nostdin -y "$@"; }
# cut <file> <from> <to> [channel filter] : one piece of an original, mono unless a filter says otherwise
cut_of() { printf '[%s:a]atrim=%s:%s,asetpts=PTS-STARTPTS,%s,aresample=32000' "$1" "$2" "$3" "${4:-aformat=channel_layouts=mono}"; }
# save <name> <kbit> : raise $tmp/<name>.wav to just under full scale and encode it
save() {
  local peak
  peak=$(ffmpeg -nostdin -i "$tmp/$1.wav" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
  ff -i "$tmp/$1.wav" -af "volume=$(awk -v p="$peak" 'BEGIN { print -1 - p }')dB" -map_metadata -1 -c:a libmp3lame -b:a "$2k" "$out/$1.mp3"
}

# One blast of the referee's pea whistle with the ring of the hall after it.
ff -i "$src/whistle.wav" -filter_complex "$(cut_of 0 0.08 1.3),afade=t=out:st=0.55:d=0.67[o]" -map '[o]' "$tmp/whistle.wav"
save whistle 80
# Full time: short, short, long.
ff -i "$src/whistle.wav" -filter_complex "$(cut_of 0 0.08 0.36),afade=t=out:st=0.22:d=0.06,apad=pad_dur=0.12,asplit[a][b];$(cut_of 0 0.08 1.6),afade=t=out:st=0.7:d=0.82[c];[a][b][c]concat=n=3:v=0:a=1[o]" -map '[o]' "$tmp/fulltime.wav"
save fulltime 80

# The roar of a goal: several eruptions of one crowd on top of each other, others on the left than on the right, then applause.
side() { # side <label> <first from to> <second from to> <applause from to>
  printf '%s[%sa];%s,adelay=350[%sb];%s,volume=0.22,adelay=600[%sc];[%sa][%sb][%sc]amix=inputs=3:duration=longest:normalize=0[%s]' \
    "$(cut_of 0 "$2" "$3")" "$1" "$(cut_of 0 "$4" "$5")" "$1" "$(cut_of 1 "$6" "$7")" "$1" "$1" "$1" "$1" "$1"
}
ff -i "$src/cheer.mp3" -i "$src/applause.ogg" -filter_complex "$(side L 42.0 48.8 24.0 29.0 3 9);$(side R 31.5 37.5 14.5 19.5 10 16);[L][R]join=inputs=2:channel_layout=stereo,highpass=f=130,acompressor=threshold=0.05:ratio=4:attack=5:release=250:makeup=5,alimiter=limit=0.9:level=disabled,atrim=0:6.6,afade=t=in:d=0.04,afade=t=out:st=3.8:d=2.8[o]" -map '[o]' "$tmp/cheer.wav"
save cheer 128

ff -i "$src/applause.ogg" -filter_complex "$(cut_of 0 3 7.6),afade=t=in:d=0.4,afade=t=out:st=2.3:d=2.3[o]" -map '[o]' "$tmp/claps.wav"
save claps 80
ff -i "$src/reactions.mp3" -filter_complex "$(cut_of 0 35.15 37.45),highpass=f=120,afade=t=in:d=0.05,afade=t=out:st=1.4:d=0.9[o]" -map '[o]' "$tmp/ooh.wav"
save ooh 80
ff -i "$src/reactions.mp3" -filter_complex "$(cut_of 0 45.2 47.0),highpass=f=110,lowpass=f=3200,afade=t=in:d=0.04,afade=t=out:st=1.0:d=0.8[o]" -map '[o]' "$tmp/groan.wav"
save groan 80

# The murmur before and after: two stretches of different length, one for each side, so that it never repeats audibly.
ff -i "$src/murmur.wav" -filter_complex "$(cut_of 0 2 16 'pan=mono|c0=c0'),highpass=f=90[o]" -map '[o]' "$tmp/crowd-left.wav"
save crowd-left 64
ff -i "$src/murmur.wav" -filter_complex "$(cut_of 0 18 35 'pan=mono|c0=c1'),highpass=f=90[o]" -map '[o]' "$tmp/crowd-right.wav"
save crowd-right 64

ls -l "$out"
