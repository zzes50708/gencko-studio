declare module 'qrcode' {
  const qr: {
    toCanvas(
      canvas: HTMLCanvasElement,
      text: string,
      options: { width: number; margin: number; errorCorrectionLevel: string }
    ): Promise<void>
    toString(text: string, options: Record<string, unknown>): Promise<string>
  }
  export default qr
}
