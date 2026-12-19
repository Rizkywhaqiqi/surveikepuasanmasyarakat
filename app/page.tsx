'use client'
import {useState} from 'react'
import Welcome from './welcome'

export default function Home(){
 const [large,set]=useState(false)
 return <Welcome large={large} resize={()=>set(!large)}/>
}
