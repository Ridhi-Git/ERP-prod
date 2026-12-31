/*
 * The page's movement, kept gentle for an all-day work screen (Ravi, 18 Dec):
 * blocks arrive one after another with a small 3D lift, headings reveal word
 * by word, and the page scrolls smoothly with a mouse wheel.
 * GSAP draws the arrivals; Lenis does the smooth scrolling.
 *
 * Errors: movement is decoration. Anyone who asked their computer for less
 * motion gets none, and phones keep their own natural scrolling. If either
 * library fails, the page simply shows still, with one console line.
 */
import { useEffect, useLayoutEffect } from 'react'
import type { RefObject } from 'react'
import gsap from 'gsap'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

const wantsStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* Plays the arrival of every .erp-tile and .erp-word inside `scope` whenever `pageId` changes. */
export function useArrival(scope: RefObject<HTMLElement | null>, pageId: string) {
  useLayoutEffect(() => {
    if (!scope.current || wantsStill()) return
    const arrival = gsap.context(() => {
      gsap.from('.erp-tile', {
        opacity: 0,
        y: 28,
        rotateX: -9,
        transformOrigin: '50% 100%',
        duration: 0.6,
        ease: 'power3.out',
        stagger: 0.06,
        clearProps: 'opacity,transform',
      })
      gsap.from('.erp-word', {
        yPercent: 110,
        duration: 0.55,
        ease: 'power3.out',
        stagger: 0.05,
        delay: 0.12,
        clearProps: 'transform',
      })
    }, scope)
    return () => arrival.revert()
  }, [scope, pageId])
}

/* The scrolling box is Astryx's content area, not the window. */
const SCROLLER = '.astryx-layout-content'

/* Smooth wheel scrolling on computers; returns to the top when the page changes. */
export function useSmoothScroll(pageId: string) {
  useEffect(() => {
    const wrapper = document.querySelector<HTMLElement>(SCROLLER)
    const content = wrapper?.firstElementChild
    if (!wrapper || !(content instanceof HTMLElement)) {
      console.warn('Smooth scrolling left out: the page has no content area yet.')
      return
    }
    wrapper.scrollTop = 0
    if (wantsStill() || window.matchMedia('(pointer: coarse)').matches) return
    /* allowNestedScroll: the wheel over a master's table moves the table, not the page */
    const lenis = new Lenis({ wrapper, content, autoRaf: true, lerp: 0.12, allowNestedScroll: true })
    return () => lenis.destroy()
  }, [pageId])
}
