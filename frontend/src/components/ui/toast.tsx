import * as React from "react"
import toast, { Toaster, ToastBar } from "react-hot-toast"
import { cn } from "@/lib/utils"

export interface ToasterProps {
  className?: string
}

const ToastContext = React.createContext<{ dismiss: (id: string) => void }>({
  dismiss: () => {},
})

export function useToast() {
  return { toast, dismiss: toast.dismiss }
}

export { Toaster }

export function toastSuccess(message: string) {
  return toast.success(message)
}

export function toastError(message: string) {
  return toast.error(message)
}
