export interface DeviceReading { device: 'lights' | 'fan' | 'ac'; on: boolean; watts: number }
export interface Room {
  name: string; temperature: number; target_temperature: number; occupancy: boolean
  power_w: number; devices: DeviceReading[]
}
export interface Building {
  timestamp: number; limit_w: number; total_w: number; available_w: number; utilization: number
  occupied_rooms: number; active_devices: number; power_by_device: Record<string, number>; rooms: Room[]
}
export interface Sample {
  t: number; tick: number; total_w: number; limit_w: number; utilization: number
  rooms: Record<string, number>; devices: Record<string, number>; occupancy: Record<string, boolean>
}
export interface Activity { t: number; tick: number; kind: 'info' | 'ok' | 'warn' | 'error'; text: string }
export interface Agent {
  agent_id: string; room: string; worker_status: 'running' | 'paused' | 'stopped' | 'error'; phase: string
  latest_observation: string; latest_decision: string; last_action: string; last_action_at: number | null
  successful_requests: number; rejected_requests: number; cycles: number; matched_rules: string[]
  steps: string[]; recent_activity: Activity[]
}
export interface EventItem {
  id: number; timestamp: number; category: string; severity: 'info' | 'success' | 'warning' | 'critical'
  description: string; room: string | null; agent: string | null; status: string; details: Record<string, string>
}
export interface AstNode { type: string; label: string; props?: Record<string, unknown>; children: AstNode[]; result?: boolean; actual?: unknown }
export interface Readable { name: string; when: string; then: string[]; sentence: string }
export interface StoredRule { id: string; name: string; source: string; enabled: boolean; readable: Readable; ast: AstNode }
export interface RoomConfig {
  name: string; target_temperature_c: number; initial_temperature_c: number; initial_occupancy: boolean
  occupancy_bias: number; heat_factor: number
}
export interface Settings {
  power_limit_w: number
  device_ratings: { lights_w: number; fan_w: number; ac_w: number }
  simulation_speed: number; ambient_min_c: number; ambient_max_c: number; occupancy_change_prob: number
  warning_threshold_pct: number; critical_threshold_pct: number; retry_cooldown_ticks: number
  manual_hold_seconds: number; rooms: RoomConfig[]
}
export interface Simulation { state: 'running' | 'paused' | 'stopped'; tick: number; speed: number }
export interface Hold { room: string; device: string; remaining_s: number }
export interface ParseIssue { line: number; column: number; message: string; stage: string; length: number; severity: string }
export interface ValidateResult {
  valid: boolean; issues: ParseIssue[]; ast: AstNode | null
  rules: (Readable & { depth: number; nodes: number })[]
}
export interface PowerDecision { approved: boolean; changed: boolean; reason: string; total_w: number; limit_w: number }
export interface Analytics {
  range: string; samples: number; peak_w: number; average_w: number
  series: { t: number; total_w: number; limit_w: number; utilization: number; rooms: Record<string, number>; devices: Record<string, number>; occupancy: Record<string, number> }[]
  energy_wh: { total: number; rooms: Record<string, number>; devices: Record<string, number> }
  requests: { approved: number; rejected: number; buckets: { t: number; approved: number; rejected: number }[] }
  activations: { by_device: Record<string, number>; by_room: Record<string, Record<string, number>> }
  occupancy_pct: Record<string, number>
}
