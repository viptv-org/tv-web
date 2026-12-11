' Generic Task-thread worker.
'
' TypeScript cannot execute inside a SceneGraph Task (the Task thread runs
' BrightScript). The TS side posts { op, ... } and receives { ok, result }.
' Add operations here when an app needs genuinely parallel background work.

sub init()
    m.top.functionName = "runWorker"
end sub

sub runWorker()
    response = { ok: false, error: "invalid request", result: invalid }
    request = m.top.request

    if request = invalid then
        m.top.response = response
        return
    end if

    op = request.op

    if op = "echo" then
        response = { ok: true, error: "", result: request.value }
    else if op = "caption-mode" then
        info = CreateObject("roDeviceInfo")
        response = { ok: true, error: "", result: info.GetCaptionsMode() }
    else if op = "device-capabilities" then
        response = deviceCapabilitiesOperation()
    else if op = "sleep" then
        ms = 0
        if request.ms <> invalid then ms = Int(request.ms)
        if ms > 0 then sleep(ms)
        response = { ok: true, error: "", result: ms }
    else if op = "json" then
        parsed = ParseJson(request.text)
        if parsed = invalid then
            response = { ok: false, error: "invalid json", result: invalid }
        else
            response = { ok: true, error: "", result: FormatJson(parsed) }
        end if
    else if op = "fetch" then
        transfer = CreateObject("roUrlTransfer")
        transfer.SetUrl(request.url)
        if request.headers <> invalid then
            for each key in request.headers
                transfer.AddHeader(key, request.headers[key])
            end for
        end if
        body = transfer.GetToString()
        response = { ok: true, error: "", result: body }
    else if op = "storage" then
        response = storageOperation(request)
    else if op = "http" then
        transfer = CreateObject("roUrlTransfer")
        transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
        transfer.InitClientCertificates()
        transfer.EnablePeerVerification(true)
        transfer.EnableHostVerification(true)
        transfer.RetainBodyOnError(true)
        transfer.SetUrl(request.url)
        if request.DoesExist("headers") and request["headers"] <> invalid then
            headersIn = request["headers"]
            for each key in headersIn
                transfer.AddHeader(key, headersIn[key])
            end for
        end if
        method = "GET"
        if request.DoesExist("method") and request["method"] <> invalid then method = UCase(request["method"])
        body = ""
        if request.DoesExist("payload") and request["payload"] <> invalid then
            payloadType = type(request["payload"])
            if payloadType = "roAssociativeArray" or payloadType = "roArray" then
                body = FormatJson(request["payload"])
            else
                body = request["payload"]
            end if
        end if
        transfer.SetRequest(method)
        port = CreateObject("roMessagePort")
        transfer.SetMessagePort(port)
        if method = "GET" then
            started = transfer.AsyncGetToString()
        else
            started = transfer.AsyncPostFromString(body)
        end if
        if not started then
            response = { ok: false, error: "Could not start the HTTP request.", result: invalid }
        else
            event = wait(60000, port)
            if type(event) = "roUrlEvent" then
                status = event.GetResponseCode()
                text = event.GetString()
                ' api.ts needs the Date header for clock-skew synchronisation, so
                ' never drop the real response headers.
                headersOut = event.GetResponseHeaders()
                if headersOut = invalid then headersOut = {}
                response = { ok: true, error: "", result: { status: status, body: text, headers: headersOut } }
            else
                response = { ok: false, error: "The HTTP request timed out.", result: invalid }
            end if
        end if
    else
        response = { ok: false, error: "unknown op: " + ToStr(op), result: invalid }
    end if

    m.top.response = response
end sub

' Keep every mutation and its durability acknowledgement in the same Task.
' Never put registry values in errors or logs.
function storageOperation(request as Object) as Object
    section = CreateObject("roRegistrySection", request.section)
    key = request.key
    action = request.action
    if action = "load" then
        value = invalid
        if section.Exists(key) then value = section.Read(key)
        if value <> invalid then
            if value = "null" then value = invalid
        end if
        return { ok: true, result: value }
    else if action = "save" then
        if not section.Write(key, request.value) then
            return { ok: false, error: "Device settings could not be saved." }
        end if
    else
        return { ok: false, error: "Invalid device storage operation." }
    end if

    ' A successful response verifies this Task's write and explicit section flush.
    if not section.Flush() then
        return { ok: false, error: "Device settings could not be saved." }
    end if
    if not section.Exists(key) or section.Read(key) <> request.value then
        return { ok: false, error: "Device settings could not be verified." }
    end if
    return { ok: true, result: invalid }
end function

function canDecodeOk(res as Dynamic) as Boolean
    if res = invalid then return false
    return res.result = true
end function

' The display geometry comes from roDeviceInfo.GetDisplaySize(); the decoder
' probe result does not carry disphres/dispvres. Keep those keys for the TS
' capability consumer, but source the values from the device display.
function readDisplayDims(target as Object, displaySize as Dynamic) as Void
    if displaySize = invalid then return
    w = 0
    h = 0
    if displaySize.w <> invalid then w = Int(displaySize.w)
    if displaySize.h <> invalid then h = Int(displaySize.h)
    if w > 0 then target.disphres = w
    if h > 0 then target.dispvres = h
end function

function readBoolProp(obj as Dynamic, key as String) as Boolean
    if obj = invalid then return false
    if not obj.DoesExist(key) then return false
    return obj[key] = true
end function

' Normalise GetVideoMode() to a "<height>p[<refresh>]" string the TS side can
' parse. Roku reports either "1920x1080x60", "1080p60", or a marketing name.
function parseVideoMode(videoMode as String, displaySize as Dynamic) as Object
    text = LCase(Trim(videoMode))
    width = 0
    height = 0
    refresh = 0
    parts = text.Split("x")
    if parts.Count() >= 2 then
        width = Int(Val(parts[0]))
        height = Int(Val(parts[1]))
        if parts.Count() >= 3 then refresh = Int(Val(parts[2]))
    else
        for each candidate in ["2160", "1440", "1080", "720", "576", "480"]
            if Instr(1, text, candidate) > 0 then
                height = Int(Val(candidate))
                exit for
            end if
        end for
        if height <= 0 and (Instr(1, text, "4k") > 0 or Instr(1, text, "uhd") > 0) then
            height = 2160
        end if
        if refresh = 0 then
            tail = Right(text, 2)
            if tail = "60" then
                refresh = 60
            else if tail = "30" then
                refresh = 30
            else if tail = "24" then
                refresh = 24
            end if
        end if
    end if
    if height <= 0 and displaySize <> invalid then
        if displaySize.h <> invalid then height = Int(displaySize.h)
        if displaySize.w <> invalid then width = Int(displaySize.w)
    end if
    if width <= 0 then
        if height >= 2160 then
            width = 3840
        else if height >= 1440 then
            width = 2560
        else if height >= 1080 then
            width = 1920
        else if height >= 720 then
            width = 1280
        else if height >= 576 then
            width = 1024
        else
            width = 720
        end if
    end if
    modeText = ""
    if height > 0 then
        modeText = height.ToStr() + "p"
        if refresh >= 50 then modeText = modeText + refresh.ToStr()
    end if
    return { text: modeText, width: width, height: height, refresh: refresh }
end function

function deviceCapabilitiesOperation() as Object
    di = CreateObject("roDeviceInfo")
    if di = invalid then
        return { ok: false, error: "roDeviceInfo unavailable", result: invalid }
    end if

    displayProps = di.GetDisplayProperties()
    hdr10 = readBoolProp(displayProps, "Hdr10")
    hlg = readBoolProp(displayProps, "HLG")
    dolbyVision = readBoolProp(displayProps, "DolbyVision")

    displaySize = di.GetDisplaySize()
    videoMode = di.GetVideoMode()
    if videoMode = invalid then videoMode = ""
    modeInfo = parseVideoMode(videoMode, displaySize)

    h264 = { supported: false, max_level: 0, ten_bit: false }
    res = di.CanDecodeVideo({ Codec: "mpeg4 avc", Profile: "high", Level: "5.1" })
    if canDecodeOk(res) then
        h264.supported = true
        h264.max_level = 51
    else
        res = di.CanDecodeVideo({ Codec: "mpeg4 avc", Profile: "high", Level: "4.2" })
        if canDecodeOk(res) then
            h264.supported = true
            h264.max_level = 42
        else
            res = di.CanDecodeVideo({ Codec: "mpeg4 avc", Profile: "high", Level: "4.1" })
            if canDecodeOk(res) then
                h264.supported = true
                h264.max_level = 41
            else
                res = di.CanDecodeVideo({ Codec: "mpeg4 avc", Profile: "high", Level: "4.0" })
                if canDecodeOk(res) then
                    h264.supported = true
                    h264.max_level = 40
                else
                    res = di.CanDecodeVideo({ Codec: "mpeg4 avc", Profile: "main", Level: "3.1" })
                    if canDecodeOk(res) then
                        h264.supported = true
                        h264.max_level = 31
                    end if
                end if
            end if
        end if
    end if
    if h264.supported then
        readDisplayDims(h264, displaySize)
    end if

    hevc = { supported: false, max_level: 0, ten_bit: false }
    res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main 10", Level: "5.1" })
    if canDecodeOk(res) then
        hevc.supported = true
        hevc.ten_bit = true
        hevc.max_level = 153
    else
        res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main 10", Level: "5.0" })
        if canDecodeOk(res) then
            hevc.supported = true
            hevc.ten_bit = true
            hevc.max_level = 150
        else
            res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main", Level: "5.0" })
            if canDecodeOk(res) then
                hevc.supported = true
                hevc.ten_bit = false
                hevc.max_level = 150
            else
                res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main 10", Level: "4.1" })
                if canDecodeOk(res) then
                    hevc.supported = true
                    hevc.ten_bit = true
                    hevc.max_level = 123
                else
                    res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main", Level: "4.1" })
                    if canDecodeOk(res) then
                        hevc.supported = true
                        hevc.ten_bit = false
                        hevc.max_level = 123
                    else
                        res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main 10", Level: "4.0" })
                        if canDecodeOk(res) then
                            hevc.supported = true
                            hevc.ten_bit = true
                            hevc.max_level = 120
                        else
                            res = di.CanDecodeVideo({ Codec: "hevc", Profile: "main", Level: "4.0" })
                            if canDecodeOk(res) then
                                hevc.supported = true
                                hevc.ten_bit = false
                                hevc.max_level = 120
                            end if
                        end if
                    end if
                end if
            end if
        end if
    end if
    if hevc.supported then
        readDisplayDims(hevc, displaySize)
    end if

    vp9 = { supported: false, ten_bit: false }
    res = di.CanDecodeVideo({ Codec: "vp9", Profile: "profile 2" })
    if canDecodeOk(res) then
        vp9.supported = true
        vp9.ten_bit = true
    else
        res = di.CanDecodeVideo({ Codec: "vp9", Profile: "profile 0" })
        if canDecodeOk(res) then
            vp9.supported = true
            vp9.ten_bit = false
        end if
    end if
    if vp9.supported then
        readDisplayDims(vp9, displaySize)
    end if

    av1 = { supported: false, ten_bit: false }
    res = di.CanDecodeVideo({ Codec: "av1", Profile: "main" })
    if canDecodeOk(res) then
        av1.supported = true
        av1.ten_bit = true
    end if
    if av1.supported then
        readDisplayDims(av1, displaySize)
    end if

    aacOk = canDecodeOk(di.CanDecodeAudio({ Codec: "aac", ChCnt: 2 }))
    ac3Ok = canDecodeOk(di.CanDecodeAudio({ Codec: "ac3", ChCnt: 6 }))
    eac3Ok = false
    eac3Channels = 0
    if canDecodeOk(di.CanDecodeAudio({ Codec: "eac3", ChCnt: 8 })) then
        eac3Ok = true
        eac3Channels = 8
    else if canDecodeOk(di.CanDecodeAudio({ Codec: "eac3", ChCnt: 6 })) then
        eac3Ok = true
        eac3Channels = 6
    end if

    return {
        ok: true,
        error: "",
        result: {
            "videoMode": modeInfo.text,
            display: {
                hdr10: hdr10,
                hlg: hlg,
                "dolbyVision": dolbyVision,
                width: modeInfo.width,
                height: modeInfo.height,
                refreshRate: modeInfo.refresh
            },
            video: {
                h264: h264,
                hevc: hevc,
                vp9: vp9,
                av1: av1
            },
            audio: {
                aac: aacOk,
                ac3: ac3Ok,
                eac3: eac3Ok,
                eac3_channels: eac3Channels
            }
        }
    }
end function
