/**
 * MediaPipe Tasks Vision – Hand Landmarker initialization
 * Uses CDN-hosted WASM for zero-config deployment
 */
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

let handLandmarker = null
let initialized = false
let initPromise = null

export async function initMediaPipe() {
    if (initialized) return { handLandmarker }
    if (initPromise) return initPromise

    initPromise = (async () => {
        const vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        )

        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
                delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
        })

        initialized = true
        return { handLandmarker }
    })()

    return initPromise
}

export function getHandLandmarker() { return handLandmarker }
