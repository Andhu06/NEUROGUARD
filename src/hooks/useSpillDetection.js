/**
 * useSpillDetection - Client-side spill detection hook
 * Uses MediaPipe Tasks Vision for hand tracking
 * Implements wrist tilt angle calculation and spill detection
 * 
 * SAFE range: 85°–115°
 * SPILL triggered after 4 consecutive breach frames
 * 5-frame moving average for smoothing
 */

import { useRef, useEffect, useCallback, useState } from 'react'
import { initMediaPipe } from '../ai/mediapipeInit'

// Landmark indices
const WRIST = 0
const MIDDLE_FINGER_MCP = 9

// Configuration
const SAFE_ANGLE_MIN = 85
const SAFE_ANGLE_MAX = 115
const BREACH_FRAMES_THRESHOLD = 4
const SMOOTHING_WINDOW_SIZE = 5

// Hand connections for drawing
const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
]

/**
 * Compute wrist angle using atan2(dy, dx)
 * Handles handedness and mirror compensation for consistent angle calculation
 * Returns angle normalized to 0–180°
 */
function computeWristAngle(landmarks, handedness = 'Right') {
    if (!landmarks || landmarks.length < 10) return null

    const wrist = landmarks[WRIST]
    const middleMcp = landmarks[MIDDLE_FINGER_MCP]

    let dx = middleMcp.x - wrist.x
    const dy = middleMcp.y - wrist.y

    // Compensate for mirrored video (scaleX(-1))
    // The video is mirrored, so we need to invert dx to get the true physical direction
    dx = -dx

    // For left hand, we need to flip the angle calculation
    // to ensure consistent angle representation with right hand
    if (handedness === 'Left') {
        dx = -dx
    }

    // Calculate angle using atan2
    let angle = Math.atan2(dy, dx) * (180 / Math.PI)

    // Normalize to 0-360
    angle = (angle + 360) % 360

    // Normalize to 0-180 (mirror symmetry)
    // This ensures the angle represents the tilt magnitude regardless of direction
    if (angle > 180) {
        angle = 360 - angle
    }

    return angle
}

/**
 * Check if angle is in safe range
 */
function isInSafeRange(angle) {
    if (angle === null) return true
    return angle >= SAFE_ANGLE_MIN && angle <= SAFE_ANGLE_MAX
}

/**
 * Play alert beep using Web Audio API
 */
function playAlertBeep() {
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()

        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)

        oscillator.frequency.value = 800
        oscillator.type = 'square'

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2)

        oscillator.start(audioContext.currentTime)
        oscillator.stop(audioContext.currentTime + 0.2)
    } catch (e) {
        console.warn('Audio play failed:', e)
    }
}

/**
 * Draw hand landmarks on canvas
 */
function drawHandOverlay(ctx, landmarks, angle, isSpill) {
    if (!landmarks || landmarks.length === 0) return

    const width = ctx.canvas.width
    const height = ctx.canvas.height

    // Draw connections
    ctx.strokeStyle = isSpill ? 'rgba(224, 82, 82, 0.9)' : 'rgba(200, 169, 81, 0.9)'
    ctx.lineWidth = 2

    for (const [start, end] of HAND_CONNECTIONS) {
        if (!landmarks[start] || !landmarks[end]) continue
        ctx.beginPath()
        ctx.moveTo(landmarks[start].x * width, landmarks[start].y * height)
        ctx.lineTo(landmarks[end].x * width, landmarks[end].y * height)
        ctx.stroke()
    }

    // Draw landmarks
    for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i]
        const x = lm.x * width
        const y = lm.y * height

        // Highlight wrist and middle MCP
        if (i === WRIST || i === MIDDLE_FINGER_MCP) {
            // Glow effect
            ctx.fillStyle = isSpill ? 'rgba(224, 82, 82, 0.4)' : 'rgba(46, 200, 124, 0.4)'
            ctx.beginPath()
            ctx.arc(x, y, 12, 0, 2 * Math.PI)
            ctx.fill()

            // Main dot
            ctx.fillStyle = isSpill ? '#E05252' : '#2EC87C'
            ctx.beginPath()
            ctx.arc(x, y, 6, 0, 2 * Math.PI)
            ctx.fill()
        } else {
            ctx.fillStyle = '#C8A951'
            ctx.beginPath()
            ctx.arc(x, y, 3, 0, 2 * Math.PI)
            ctx.fill()
        }
    }

    // Draw angle line between wrist and middle MCP
    const wrist = landmarks[WRIST]
    const middleMcp = landmarks[MIDDLE_FINGER_MCP]

    ctx.strokeStyle = isSpill ? '#E05252' : '#2EC87C'
    ctx.lineWidth = 3
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(wrist.x * width, wrist.y * height)
    ctx.lineTo(middleMcp.x * width, middleMcp.y * height)
    ctx.stroke()
    ctx.setLineDash([])

    // Draw angle value near wrist
    if (angle !== null) {
        ctx.fillStyle = isSpill ? '#E05252' : '#2EC87C'
        ctx.font = 'bold 16px Outfit, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(`${angle.toFixed(1)}°`, wrist.x * width, wrist.y * height - 15)
    }
}

export default function useSpillDetection({ videoRef, canvasRef, onMetrics, active }) {
    const animRef = useRef(null)
    const lastVideoTime = useRef(-1)
    const mpRef = useRef(null)
    const [aiReady, setAiReady] = useState(false)

    // Spill detection state
    const angleBufferRef = useRef([])
    const breachCounterRef = useRef(0)
    const lastSpillTimeRef = useRef(0)
    const wasSpillRef = useRef(false)

    const stopLoop = useCallback(() => {
        if (animRef.current) {
            cancelAnimationFrame(animRef.current)
            animRef.current = null
        }
    }, [])

    const startLoop = useCallback(async () => {
        // Initialize MediaPipe (HandLandmarker only)
        if (!mpRef.current) {
            try {
                setAiReady(false)
                const { handLandmarker } = await initMediaPipe()
                mpRef.current = { handLandmarker }
                setAiReady(true)
            } catch (err) {
                console.error('MediaPipe init failed:', err)
                return
            }
        }

        const { handLandmarker } = mpRef.current

        function detect() {
            const video = videoRef.current
            const canvas = canvasRef.current
            if (!video || !canvas || video.readyState < 2) {
                animRef.current = requestAnimationFrame(detect)
                return
            }

            const now = performance.now()
            if (video.currentTime === lastVideoTime.current) {
                animRef.current = requestAnimationFrame(detect)
                return
            }
            lastVideoTime.current = video.currentTime

            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            const ctx = canvas.getContext('2d')
            ctx.clearRect(0, 0, canvas.width, canvas.height)

            // Run hand detection
            let handResults = null
            try {
                handResults = handLandmarker.detectForVideo(video, now)
            } catch (_e) { /* detection error – skip frame */ }

            const handLandmarks = handResults?.landmarks?.[0] || null
            const handedness = handResults?.handedness?.[0]?.[0]?.categoryName || 'Right'

            // Compute wrist angle
            let rawAngle = null
            let smoothedAngle = null
            let state = 'safe'
            let breachCount = 0

            if (handLandmarks) {
                rawAngle = computeWristAngle(handLandmarks, handedness)

                if (rawAngle !== null) {
                    // Add to smoothing buffer
                    angleBufferRef.current.push(rawAngle)
                    if (angleBufferRef.current.length > SMOOTHING_WINDOW_SIZE) {
                        angleBufferRef.current.shift()
                    }

                    // Calculate smoothed angle (moving average)
                    smoothedAngle = angleBufferRef.current.reduce((a, b) => a + b, 0) / angleBufferRef.current.length

                    // Check if in safe range
                    const inSafe = isInSafeRange(smoothedAngle)

                    if (inSafe) {
                        breachCounterRef.current = 0
                        state = 'safe'
                    } else {
                        breachCounterRef.current++
                        breachCount = breachCounterRef.current
                        if (breachCounterRef.current >= BREACH_FRAMES_THRESHOLD) {
                            state = 'spill'
                            // Play sound only when transitioning to spill
                            if (!wasSpillRef.current) {
                                playAlertBeep()
                                lastSpillTimeRef.current = now
                            }
                        }
                    }

                    wasSpillRef.current = state === 'spill'

                    // Draw overlay
                    drawHandOverlay(ctx, handLandmarks, smoothedAngle, state === 'spill')
                }
            } else {
                // No hand detected - reset
                angleBufferRef.current = []
                breachCounterRef.current = 0
                state = 'safe'
            }

            // Report metrics
            onMetrics?.({
                angle: smoothedAngle,
                rawAngle: rawAngle,
                state: state,
                breachCount: breachCount,
                handDetected: !!handLandmarks,
                handedness: handedness,
                aiReady: true,
            })

            animRef.current = requestAnimationFrame(detect)
        }

        animRef.current = requestAnimationFrame(detect)
    }, [videoRef, canvasRef, onMetrics])

    useEffect(() => {
        if (active) {
            startLoop()
        } else {
            stopLoop()
            // Reset state
            angleBufferRef.current = []
            breachCounterRef.current = 0
            wasSpillRef.current = false
        }
        return stopLoop
    }, [active, startLoop, stopLoop])

    const resetDetection = useCallback(() => {
        angleBufferRef.current = []
        breachCounterRef.current = 0
        wasSpillRef.current = false
    }, [])

    return { stopLoop, startLoop, resetDetection, aiReady }
}
