sub init()
end sub

sub sampleVideo()
    video = m.top.target
    if video = invalid or video.position = invalid then return
    evidence = {
        sequence: m.top.sample,
        state: video.state,
        positionseconds: CDbl(video.position),
        audioformat: video.audioFormat,
        currentaudiotrack: video.currentAudioTrack,
        videoformat: video.videoFormat,
        positioninfosupported: video.hasField("positionInfo")
    }
    if evidence.positioninfosupported then
        info = video.positionInfo
        if info <> invalid then
            if info.audio <> invalid then evidence.audioposition = CDbl(info.audio)
            if info.video <> invalid then evidence.videoposition = CDbl(info.video)
        end if
    end if
    m.top.evidence = evidence
end sub
