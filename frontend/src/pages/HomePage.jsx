//displays upcomoing events with search, category filters and bottem nav bar
/**
 * update 02/12/26- Katie
 * displays the student home screen with event search, category filters. the bottom nav is in components/Layout.jsx.
 * logged-out visitors only see the event names and who runs them; the date, location and time show once they log in.
 * the events come from the backend through api.js.
 */

import {useState} from 'react';//importing react
import { getEvents } from '../api'
import { CategoryBadge } from '../components/EventCard'
import Icon from '../components/Icon'
import { navigate } from '../router'
import { CATEGORIES, longDate, timeRange } from '../utils/format'
import { useLoad } from '../utils/useLoad'
import './HomePage.css';

export default function HomePage ({ user, onProfileClick }){
    const[searchTerm, setSearchTerm]=useState('');//store user input from search bar
    const[selectedCategory, setSelectedCategory]=useState('All');// to track which filter button is choosen

    const categories = ['All', ...CATEGORIES]; //categories to choose from
    const { data, error, loading } = useLoad(() => getEvents(), [user?.email]);
//filter events based on what the user chooses
    const filteredEvents = (data || []).filter((event)=>{
        const matchesSearch=
        event.title.toLowerCase().includes(searchTerm.toLowerCase())||
        (event.host || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory =
        selectedCategory === 'All'|| event.category === selectedCategory;
        return matchesSearch && matchesCategory;
    })
    /* ^ then checks to see whether the search matches event title etc,
also checks if event matches the button that user selected
then it retains event in array only if it passes
*/

/* what the page will have in terms of titles, banners, search inputs
*/
    return(
        <div className= "homepage-container">
            <header className ="wireframe-header">
                <h2>Student Home</h2>
                <button className = "menu-icon-btn" aria-label="Open menu">
                <Icon name="menu" size={24} />
                </button>
                </header>

                {/*search input*/}
                <div className="search-container">
                <input
                type="text"
                placeholder="Search events or societies..."
                value= {searchTerm}
                onChange={(e)=> setSearchTerm(e.target.value)}
                />
                <span className = "search-icon"><Icon name="search" size={18} /></span>
                </div>

                {/* category filter section*/}
                <section className="filter-section">
                    {/*loops thrpugh categories to render the filter buttons*/}
                    {categories.map((category)=>(
                        <button 
                        key={category}
                        className={`filter-btn ${
                            selectedCategory === category ? 'active': ''
                        }`}
                        onClick = {() => setSelectedCategory(category)}
                        >
                            {category}
                            </button>
                            ))}
                        </section>

        <h3 className= "section-title"> Upcoming Events</h3>
        {/*logged-out visitors get a login prompt above the event names*/}
        {!user && (
            <div className="events-locked" style={{ textAlign: 'center', padding: '0 1rem 1.5rem' }}>
                <p>Log in with your student account to view upcoming event details and register.</p>
                <button type="button" className="btn" onClick={onProfileClick}>
                    Log in to see events
                </button>
            </div>
        )}
        {/*main event display section using css grid*/}
        <main className= "events-list">
            {loading && <p className="no-results">Loading…</p>}
            {error && <p className="msg msg-error">{error}</p>}
            {/*if it exists, render cards if not then display an empty state*/}
            {filteredEvents.length > 0? (
                filteredEvents.map((event)=>(
                    <div key= {event.id} className="event-card">
                        <CategoryBadge category={event.category} />
                        {/*event titles and organizer title*/}
                        <h4> {event.title}</h4>
                        {event.host && <p className = "organiser"> Organized by {event.host}</p>}
                        {/*only logged in students see the date, location and time*/}
                        {user ? (
                        <>
                        <div className="event-details">
                            <p><strong>Date:</strong> {longDate(event.startsAt)}</p>
                            <p> <strong>Location:</strong> {event.location}</p>
                            <p> <strong>Time:</strong> {timeRange(event.startsAt, event.endsAt)}</p>
                            </div>
                            {/*the event page has the full details and the register button*/}
                            <button type="button" className = "btn btn-small" style={{ marginTop: '0.75rem' }} onClick={() => navigate(`/events/${event.id}`)}>
                                View and register
                            </button>
                        </>
                        ):(
                            <p className="event-details">Log in to see the date, location and time.</p>
                        )}
                            </div>
                ))
            ):(
                data && <p className  = "no-results"> {data.length === 0 ? 'No upcoming events yet.' : 'No Events matching your results.'} </p>
            )}
            </main>

            </div>
    );
}          

