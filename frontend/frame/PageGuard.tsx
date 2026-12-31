/*
 * Keeps an error on one page from blanking the whole ERP (24 Dec: Import from Excel left a black
 * screen). The top bar stays, and the page says what happened and can be opened again.
 *
 * Errors: this is where one nobody expected ends up. It is told to the person here and written to the console.
 */
import { Component } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { VStack } from '@astryxdesign/core/VStack'

type Props = { address: string; children: ReactNode }

/* React only hands such errors to a class. */
export class PageGuard extends Component<Props, { hasFailed: boolean }> {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('This page stopped because of an error.', error)
  }

  /* another page is not the one that failed */
  componentDidUpdate(before: Props) {
    if (this.state.hasFailed && before.address !== this.props.address) this.setState({ hasFailed: false })
  }

  render() {
    if (!this.state.hasFailed) return this.props.children
    return (
      <VStack gap={3} hAlign="start">
        <Heading level={2}>This page stopped working</Heading>
        <Text color="secondary">What was saved before is safe. Something typed and not saved may be lost.</Text>
        <Button label="Open it again" variant="primary" onClick={() => this.setState({ hasFailed: false })} />
      </VStack>
    )
  }
}
