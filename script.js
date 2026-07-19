// ===== One Piece Portfolio JavaScript =====

document.addEventListener('DOMContentLoaded', () => {
    // Loading Screen
    const loadingScreen = document.getElementById('loading-screen');
    const loadingProgress = document.querySelector('.loading-progress');
    
    setTimeout(() => {
        loadingProgress.style.width = '100%';
    }, 100);
    
    setTimeout(() => {
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
            loadingScreen.style.display = 'none';
        }, 500);
    }, 2300);

    // Mobile Navigation
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    const navItems = document.querySelectorAll('.nav-links a');

    hamburger.addEventListener('click', () => {
        hamburger.classList.toggle('active');
        navLinks.classList.toggle('active');
    });

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            hamburger.classList.remove('active');
            navLinks.classList.remove('active');
        });
    });

    // Navbar Scroll Effect
    const navbar = document.getElementById('navbar');
    let lastScroll = 0;

    window.addEventListener('scroll', () => {
        const currentScroll = window.pageYOffset;
        
        if (currentScroll > 100) {
            navbar.style.background = 'rgba(10, 22, 40, 0.98)';
            navbar.style.boxShadow = '0 2px 20px rgba(0, 0, 0, 0.5)';
        } else {
            navbar.style.background = 'rgba(10, 22, 40, 0.95)';
            navbar.style.boxShadow = 'none';
        }
        
        lastScroll = currentScroll;
    });

    // Smooth Scroll for Navigation Links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                const offsetTop = target.offsetTop - 70;
                window.scrollTo({
                    top: offsetTop,
                    behavior: 'smooth'
                });
            }
        });
    });

    // Scroll Animations with Intersection Observer
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -100px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                
                // Animate skill bars when visible
                if (entry.target.classList.contains('skill-item')) {
                    const skillFill = entry.target.querySelector('.skill-fill');
                    const skillLevel = parseInt(entry.target.getAttribute('data-skill'));
                    skillFill.style.width = skillLevel + '%';
                }
            }
        });
    }, observerOptions);

    // Observe all sections and skill items
    document.querySelectorAll('section').forEach(section => {
        section.classList.add('fade-in');
        observer.observe(section);
    });

    document.querySelectorAll('.skill-item').forEach(skill => {
        skill.classList.add('fade-in');
        observer.observe(skill);
    });

    // Project Cards Animation
    const projectCards = document.querySelectorAll('.project-card');
    projectCards.forEach((card, index) => {
        card.style.transitionDelay = (index * 0.1) + 's';
    });

    // Contact Form Handling
    const contactForm = document.getElementById('contact-form');
    
    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        // Get form values
        const formData = new FormData(contactForm);
        const name = formData.get('name') || contactForm.querySelector('input[type="text"]').value;
        const email = formData.get('email') || contactForm.querySelector('input[type="email"]').value;
        const message = contactForm.querySelector('textarea').value;
        
        // Show success message (in real app, send to backend)
        showNotification('Message sent via Den Den Mushi! 📞', 'success');
        
        // Reset form
        contactForm.reset();
        
        // Log for demonstration
        console.log('Contact Form Submission:', { name, email, message });
    });

    // Notification System
    function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 100px;
            right: 20px;
            background: ${type === 'success' ? 'linear-gradient(45deg, #28a745, #20c997)' : 'linear-gradient(45deg, #007bff, #00d4ff)'};
            color: white;
            padding: 15px 25px;
            border-radius: 10px;
            box-shadow: 0 5px 15px rgba(0, 0, 0, 0.3);
            z-index: 10000;
            animation: slideIn 0.3s ease-out;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 3000);
    }

    // Add keyframe animations for notifications
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from {
                transform: translateX(400px);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        
        @keyframes slideOut {
            from {
                transform: translateX(0);
                opacity: 1;
            }
            to {
                transform: translateX(400px);
                opacity: 0;
            }
        }
    `;
    document.head.appendChild(style);

    // Parallax Effect for Hero Section
    const heroSection = document.querySelector('.hero');
    const waves = document.querySelector('.waves');
    
    window.addEventListener('scroll', () => {
        const scrolled = window.pageYOffset;
        if (heroSection && waves) {
            waves.style.transform = `translateY(${scrolled * 0.5}px)`;
        }
    });

    // Easter Egg - Konami Code
    const konamiCode = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let konamiIndex = 0;
    
    document.addEventListener('keydown', (e) => {
        if (e.key === konamiCode[konamiIndex]) {
            konamiIndex++;
            if (konamiIndex === konamiCode.length) {
                activateEasterEgg();
                konamiIndex = 0;
            }
        } else {
            konamiIndex = 0;
        }
    });

    function activateEasterEgg() {
        showNotification('🏴‍☠️ Yohohoho! You found the secret! 🎵', 'success');
        
        // Add special effect
        document.body.style.animation = 'pulse 0.5s infinite';
        setTimeout(() => {
            document.body.style.animation = '';
        }, 3000);
    }

    // Dynamic Bounty Calculator (Fun Feature)
    function calculateBounty() {
        const skills = document.querySelectorAll('.skill-item');
        let totalSkill = 0;
        
        skills.forEach(skill => {
            totalSkill += parseInt(skill.getAttribute('data-skill'));
        });
        
        const averageSkill = totalSkill / skills.length;
        const bounty = Math.floor(averageSkill * 1000000);
        
        return bounty.toLocaleString();
    }

    // Update bounty poster with calculated value
    const bountyAmount = document.querySelector('.bounty-amount');
    if (bountyAmount) {
        // You can uncomment this to dynamically calculate bounty
        // bountyAmount.textContent = '฿ ' + calculateBounty();
    }

    // Typing Effect for Hero Title
    const pirateTitle = document.querySelector('.pirate-title');
    if (pirateTitle) {
        const originalText = pirateTitle.textContent;
        pirateTitle.textContent = '';
        
        let charIndex = 0;
        function typeWriter() {
            if (charIndex < originalText.length) {
                pirateTitle.textContent += originalText.charAt(charIndex);
                charIndex++;
                setTimeout(typeWriter, 100);
            }
        }
        
        // Start typing after loading screen
        setTimeout(typeWriter, 2500);
    }

    // Project Modal (Optional Enhancement)
    const viewButtons = document.querySelectorAll('.view-btn');
    
    viewButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            const projectCard = this.closest('.project-card');
            const projectName = projectCard.querySelector('h3').textContent;
            
            showNotification(`Setting sail to ${projectName}! ⛵`, 'info');
            
            // In a real application, you would open a modal or navigate to project page
            console.log('View project:', projectName);
        });
    });

    // Skill Level Animation on Scroll
    const skillItems = document.querySelectorAll('.skill-item');
    
    const skillObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const skillFill = entry.target.querySelector('.skill-fill');
                const skillLevel = parseInt(entry.target.getAttribute('data-skill'));
                
                setTimeout(() => {
                    skillFill.style.width = skillLevel + '%';
                }, 200);
            }
        });
    }, { threshold: 0.5 });

    skillItems.forEach(skill => {
        skillObserver.observe(skill);
    });

    // Console Welcome Message
    console.log('%c🏴‍☠️ Welcome Aboard! 🏴‍☠️', 'font-size: 20px; color: #ffd700; text-shadow: 2px 2px 4px #000;');
    console.log('%cLooking for the One Piece of code? You\'ve come to the right place!', 'font-size: 14px; color: #1e90ff;');
    console.log('%cDeveloper Skills: Full Stack | Problem Solver | Coffee Enthusiast ☕', 'font-size: 12px; color: #28a745;');

    // Add floating particles effect (optional)
    function createParticles() {
        const particleCount = 20;
        const hero = document.querySelector('.hero');
        
        if (!hero) return;
        
        for (let i = 0; i < particleCount; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            particle.innerHTML = '✨';
            particle.style.cssText = `
                position: absolute;
                font-size: ${Math.random() * 20 + 10}px;
                left: ${Math.random() * 100}%;
                top: ${Math.random() * 100}%;
                opacity: ${Math.random() * 0.5 + 0.3};
                animation: float ${Math.random() * 3 + 2}s infinite ease-in-out;
                pointer-events: none;
            `;
            hero.appendChild(particle);
        }
    }

    // Uncomment to enable particles
    // createParticles();

    // Performance: Lazy Load Images (if you add real images later)
    if ('IntersectionObserver' in window) {
        const imageObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    img.src = img.dataset.src;
                    img.classList.add('loaded');
                    imageObserver.unobserve(img);
                }
            });
        });

        document.querySelectorAll('img[data-src]').forEach(img => {
            imageObserver.observe(img);
        });
    }

    // Add active state to navigation based on scroll position
    const sections = document.querySelectorAll('section[id]');
    
    window.addEventListener('scroll', () => {
        const scrollPosition = window.scrollY + 100;
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.offsetHeight;
            const sectionId = section.getAttribute('id');
            
            if (scrollPosition >= sectionTop && scrollPosition < sectionTop + sectionHeight) {
                document.querySelectorAll('.nav-links a').forEach(link => {
                    link.classList.remove('active');
                    if (link.getAttribute('href') === `#${sectionId}`) {
                        link.classList.add('active');
                    }
                });
            }
        });
    });

    // Add CSS for active nav link
    const activeStyle = document.createElement('style');
    activeStyle.textContent = `
        .nav-links a.active {
            color: #ffd700 !important;
        }
        .nav-links a.active::after {
            width: 100%;
        }
    `;
    document.head.appendChild(activeStyle);

    console.log('%c⚓ All systems ready! Let\'s set sail! ⚓', 'font-size: 16px; color: #d4af37;');
});
