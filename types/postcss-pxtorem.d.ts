declare module 'postcss-pxtorem' {
  interface PxToRemOptions {
    rootValue?: number | ((input: { file?: string }) => number)
    unitPrecision?: number
    propList?: string[]
    selectorBlackList?: Array<string | RegExp>
    replace?: boolean
    mediaQuery?: boolean
    minPixelValue?: number
    exclude?: string | RegExp | ((file: string) => boolean)
  }

  const pxtorem: (options?: PxToRemOptions) => {
    postcssPlugin: string
    Once: (root: unknown) => void
  }

  export default pxtorem
}
