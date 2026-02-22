import React, { useState, useCallback, useRef } from 'react'
import Layout from '../components/Layout'
import CameraFeed from '../components/CameraFeed'

// In dev mode we show debug — hide in production
const IS_DEV = import.meta.env.DEV

function MetricCard({ label, value, unit, sub, colorClass, icon, progress, glowColor }) {
    return (
        <div className="glass-card" style={{
            padding: '18px 20px',
            boxShadow: glowColor ? `0 0 20px ${glowColor}25, inset 0 0 10px ${glowColor}08` : undefined,
            transition: 'box-shadow 0.6s ease',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
                <span style={{ fontSize: '1.2rem' }}>{icon}</span>
            </div>
            <div className={`metric-value ${colorClass || ''}`} style={{ marginBottom: 4 }}>{value}</div>
            {unit && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{unit}</div>}

            {progress !== undefined && (
                <div style={{ marginTop: 10, background: 'rgba(255,255,255,0.07)', borderRadius: 4, height: 4, overflow: 'hidden' }}>
                    <div style={{
                        height: '100%', width: `${progress}%`,
                        background: 'currentColor', borderRadius: 4, transition: 'width 0.4s ease'
                    }} className={colorClass || ''} />
                </div>
            )}

            {sub && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 8 }}>{sub}</div>}
        </div>
    )
}

export default function PatientDashboard() {
    const [metrics, setMetrics] = useState({
        angle: null,
        state: 'safe',
        breachCount: 0,
        handDetected: false,
        aiReady: false,
    })
    const [sessionActive, setSessionActive] = useState(false)
    const [showDebug, setShowDebug] = useState(IS_DEV)
    const cameraRef = useRef(null)

    const handleMetrics = useCallback((m) => {
        setMetrics(m)
    }, [])

    const handleStartSession = () => {
        setSessionActive(true)
        setMetrics({
            angle: null,
            state: 'safe',
            breachCount: 0,
            handDetected: false,
            aiReady: false,
        })
    }

    const handleEndSession = () => {
        setSessionActive(false)
    }

    // Determine alert level for camera border
    const getAlertLevel = () => {
        if (metrics.state === 'spill') return 'spill'
        if (metrics.angle !== null && (metrics.angle < 85 || metrics.angle > 115)) return 'warning'
        return 'none'
    }

    return (
        <Layout>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: 4 }}>
                        Live <span className="text-gold">Motor Analysis</span>
                    </h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        Real-time AI-powered hand monitoring · Client-side detection
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    {IS_DEV && sessionActive && (
                        <button
                            className="btn-outline"
                            onClick={() => setShowDebug(d => !d)}
                            style={{ padding: '6px 12px', fontSize: '0.72rem' }}
                        >
                            {showDebug ? '🐛 Hide Debug' : '🐛 Debug'}
                        </button>
                    )}
                    {!sessionActive ? (
                        <button className="btn-gold" onClick={handleStartSession} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>▶</span> Start Session
                        </button>
                    ) : (
                        <button className="btn-danger" onClick={handleEndSession} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>◼</span> End Session
                        </button>
                    )}
                </div>
            </div>

            {/* Main grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20, marginBottom: 20 }}>
                {/* Camera Area wrapper */}
                <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                    <CameraFeed
                        ref={cameraRef}
                        onMetrics={handleMetrics}
                        active={sessionActive}
                        tiltAlertLevel={getAlertLevel()}
                        aiReady={metrics.aiReady}
                        handDetected={metrics.handDetected}
                    />

                    {/* Dev-only debug overlay */}
                    {showDebug && sessionActive && (
                        <div style={{
                            position: 'absolute', top: 16, left: 16, zIndex: 50,
                            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
                            padding: '12px 16px', borderRadius: '8px',
                            border: '1px solid var(--border-gold)',
                            pointerEvents: 'none',
                            fontFamily: 'monospace', fontSize: '0.78rem',
                            color: 'lime', lineHeight: 1.5,
                            minWidth: '220px',
                        }}>
                            <div style={{ color: '#fff', fontWeight: 'bold', marginBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '4px' }}>
                                [DEBUG SPILL DETECTION]
                            </div>
                            <div>Angle       : {metrics.angle?.toFixed(1) ?? '--'}°</div>
                            <div>Hand        : {metrics.handedness || 'Unknown'}</div>
                            <div>State       : {metrics.state}</div>
                            <div>Breach Count: {metrics.breachCount}</div>
                            <div>Hand Detected: {metrics.handDetected ? '✅' : '❌'}</div>
                            <div>AI Ready    : {metrics.aiReady ? '✅' : '❌'}</div>
                        </div>
                    )}
                </div>

                {/* Metrics panel */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Spill Status Card */}
                    <div className="glass-card" style={{
                        padding: '20px',
                        textAlign: 'center',
                        boxShadow: metrics.state === 'spill'
                            ? '0 0 30px rgba(224,82,82,0.3), inset 0 0 20px rgba(224,82,82,0.1)'
                            : undefined,
                        borderColor: metrics.state === 'spill' ? 'rgba(224,82,82,0.5)' : undefined,
                    }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
                            Spill Status
                        </div>
                        <div style={{
                            fontSize: '4rem', fontFamily: 'var(--font-display)', fontWeight: 900,
                            lineHeight: 1,
                            color: metrics.state === 'spill' ? 'var(--danger)' : 'var(--success)',
                            marginBottom: 6,
                        }}>
                            {metrics.state === 'spill' ? 'SPILL' : 'SAFE'}
                        </div>
                        <div style={{
                            display: 'inline-block', padding: '4px 16px', borderRadius: 20,
                            background: metrics.state === 'spill' ? 'rgba(224,82,82,0.15)' : 'rgba(46,200,124,0.15)',
                            border: `1px solid ${metrics.state === 'spill' ? 'rgba(224,82,82,0.3)' : 'rgba(46,200,124,0.3)'}`,
                            color: metrics.state === 'spill' ? 'var(--danger)' : 'var(--success)',
                            fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.85rem',
                        }}>
                            {metrics.state === 'spill' ? 'CRITICAL' : 'NORMAL'}
                        </div>
                    </div>

                    {/* Wrist Angle Card */}
                    <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                                Wrist Angle
                            </span>
                        </div>
                        <div style={{ position: 'relative', width: 120, height: 120 }}>
                            <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ transform: 'rotate(-90deg)' }}>
                                <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
                                <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="8" strokeDasharray="62.8 251.2" />
                                <circle cx="50" cy="50" r="40" fill="none"
                                    stroke={metrics.state === 'spill' ? 'var(--danger)' : metrics.angle !== null && (metrics.angle < 85 || metrics.angle > 115) ? 'var(--warning)' : 'var(--success)'}
                                    strokeWidth="8"
                                    strokeDasharray={`${(Math.min(180, metrics.angle || 0) / 180) * 125.6} 251.2`}
                                    style={{ transition: 'stroke-dasharray 0.3s ease, stroke 0.3s ease' }}
                                />
                            </svg>
                            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                <div style={{ fontSize: '1.4rem', fontFamily: 'var(--font-display)', fontWeight: 800, color: '#fff', lineHeight: 1 }}>
                                    {metrics.angle !== null ? Math.round(metrics.angle) : '--'}°
                                </div>
                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 2 }}>degrees</div>
                            </div>
                        </div>
                        <div style={{ marginTop: 10, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            Safe range: 85°–115°
                        </div>
                    </div>

                    {/* Breach Count Card */}
                    <MetricCard
                        label="Breach Count"
                        value={metrics.breachCount}
                        unit="/ 4 frames"
                        icon="⚠️"
                        colorClass={metrics.breachCount >= 4 ? 'severity-severe' : metrics.breachCount > 0 ? 'severity-mild' : 'severity-stable'}
                        progress={Math.min(100, (metrics.breachCount / 4) * 100)}
                    />

                    {/* Hand Detection Status */}
                    <div className="glass-card" style={{
                        padding: '18px 20px',
                        boxShadow: metrics.handDetected
                            ? '0 0 20px rgba(46,200,124,0.2), inset 0 0 10px rgba(46,200,124,0.05)'
                            : '0 0 20px rgba(224,154,48,0.2), inset 0 0 10px rgba(224,154,48,0.05)',
                        transition: 'box-shadow 0.6s ease',
                        borderColor: metrics.handDetected ? 'rgba(46,200,124,0.3)' : 'rgba(224,154,48,0.3)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                                Hand Detection
                            </span>
                            <span style={{ fontSize: '1.2rem' }}>{metrics.handDetected ? '✋' : '❌'}</span>
                        </div>
                        <div style={{
                            fontFamily: 'var(--font-display)', fontWeight: 800,
                            fontSize: '1.8rem', lineHeight: 1,
                            color: metrics.handDetected ? 'var(--success)' : 'var(--warning)',
                        }}>
                            {metrics.handDetected ? 'Detected' : 'Not Detected'}
                        </div>
                    </div>

                    {/* Instructions Card */}
                    <div className="glass-card" style={{ padding: '16px 20px' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>
                            Instructions
                        </div>
                        <ul style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', paddingLeft: 16, margin: 0 }}>
                            <li style={{ marginBottom: 6 }}>Show your hand to camera</li>
                            <li style={{ marginBottom: 6 }}>Keep wrist angle 85°–115° for SAFE</li>
                            <li>SPILL triggers after 4 breach frames</li>
                        </ul>
                    </div>
                </div>
            </div>
        </Layout>
    )
}
