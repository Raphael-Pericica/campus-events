//displays upcomoing events with search, category filters and bottem nav bar
//using mock data rn for testing layout before connecting to api.js
/**
 * update 02/12/26- Katie
 * displays the student home screen with event search, category filters, and bottom navigation.
 * only shows full upcoming event cards when a user is logged in; logged-out visitors see a login prompt instead of information.
 * uses mock event data for layout testing before connecting to api.js.
 */

import {useState} from 'react';//importing react
import './HomePage.css';

/*temp mock to test the layout, we can change to suit us*/
const MOCK_EVENTS =[
    {
        id:1,
        title:'CS Society Tech Talk',
        time:'9:00 AM',
        organizer: 'Computer Science Society',
        location: 'Computer Science Center',
        date: 'November 10th 2026',
        category: 'Academic',
    },
    {
        id:2,
        title:'GAA Training Session',
        time:'11:00 AM',
        organizer:'Maynooth GAA',
        location:'North Campus Pitch',
        date: '2nd November 2026',
        category: 'Sports',
    },
    {
        id:3,
        title:'IBM Talk',
        time:'10:00 AM',
        organizer: 'IBM',
        location:'Callan Hall',
        date: '5th November 2026',
        category: 'Workshops',
    },
];
export default function HomePage ({ user, onProfileClick }){
    const[searchTerm, setSearchTerm]=useState('');//store user input from search bar
    const[selectedCategory, setSelectedCategory]=useState('All');// to track which filter button is choosen

    const categories = ['All', 'Academic', 'Social', 'Sports','Workshops']; //categories to choose from
//filter events based on what the user chooses
    const filteredEvents = MOCK_EVENTS.filter((event)=>{
        const matchesSearch=
        event.title.toLowerCase().includes(searchTerm.toLowerCase())||
        event.organizer.toLowerCase().includes(searchTerm.toLowerCase());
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
                ☰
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
                <span className = "search-icon">⌕</span>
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
        {/*main event display section using css grid*/}
        {user ? (
        <main className= "events-list">
            {/*if it exists, render cards if not then display an empty state*/}
            {filteredEvents.length > 0? (
                filteredEvents.map((event)=>(
                    <div key= {event.id} className="event-card">
                        <span className = 'badge'> {event.category}</span>
                        {/*event titles and organizer title*/}
                        <h4> {event.title}</h4>
                        <p className = "organiser"> Organized by {event.organizer}</p>
                        <div className="event-details">
                            <p><strong>Date:</strong> {event.date}</p>
                            <p> <strong>Location:</strong> {event.location}</p>
                            <p> <strong>Time:</strong> {event.time}</p>
                            </div>
                            <button className = "register-btn">Register</button>
                            </div>
                ))
            ):(
                /*action button*/
            <p className  = "no-results"> No Events matching your results. </p>
            )}  
            </main>
         ):(
            <div className="events-locked" style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                <p>Log in with your student account to view upcoming event details and register.</p>
                <button type="button" className="register-btn" onClick={onProfileClick}>
                    Log in to see events
                </button>
            </div>
        )}

            {/*bottom nav bar*/}
            <nav className = "bottom-navbar">
                <button className="nav-item active">
                    <span className= "nav-icon">⌂</span>
                    <span className= "nav-label">Home</span>
                </button>
                <button className="nav-item">
                    <span className= "nav-icon">✦</span>
                    <span className= "nav-label">Events</span>
                </button>
                <button className="nav-item">
                    <span className= "nav-icon">⊞</span>
                    <span className= "nav-label">Calender</span>
                </button>
                <button className="nav-item" onClick={onProfileClick}>
                    <span className= "nav-icon">☺</span>
                    <span className= "nav-label">Profile</span>
                </button>
                </nav>
            </div>
    );
}          

