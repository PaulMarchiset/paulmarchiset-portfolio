import { ref, onMounted, onUnmounted } from "vue"

const format = (date: Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)

// The clock starts as a placeholder rather than a real time: the server and the
// visitor's browser render at different instants, so formatting during setup
// causes a hydration mismatch. The first real value lands on mount, then the
// interval keeps it current for people who leave the page open.
export const useParisTime = () => {
  const time = ref("--:--")

  let timer: ReturnType<typeof setInterval> | undefined

  onMounted(() => {
    time.value = format(new Date())
    // Ticking every second rather than every minute keeps the display within a
    // second of the minute rollover. Assigning an unchanged string is a no-op
    // for Vue, so this only re-renders once a minute.
    timer = setInterval(() => {
      time.value = format(new Date())
    }, 1000)
  })

  onUnmounted(() => clearInterval(timer))

  return time
}
