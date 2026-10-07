# E-Commerce Frontend - Project Structure

## Overview
A complete production-ready e-commerce frontend built with React, Redux Toolkit, React Router, and Tailwind CSS.

## Tech Stack
- **React 18** - UI library
- **Vite** - Build tool and dev server
- **Redux Toolkit** - State management
- **React Router 7** - Client-side routing
- **Axios** - HTTP client for API calls
- **Tailwind CSS** - Utility-first CSS framework
- **Lucide React** - Icon library
- **Sonner** - Toast notifications

## Folder Structure

```
/src/app/
├── components/           # Reusable UI components
│   ├── ui/              # shadcn/ui components (pre-built)
│   ├── figma/           # Figma-specific components
│   ├── Navbar.tsx       # Navigation bar
│   ├── Footer.tsx       # Footer component
│   ├── ProductCard.tsx  # Product card component
│   ├── Layout.tsx       # Main layout wrapper
│   ├── LoadingSpinner.tsx
│   └── ErrorMessage.tsx
│
├── pages/               # Page components
│   ├── HomePage.tsx
│   ├── ProductListingPage.tsx
│   ├── ProductDetailsPage.tsx
│   ├── CartPage.tsx
│   ├── CheckoutPage.tsx
│   ├── LoginPage.tsx
│   ├── SignupPage.tsx
│   ├── ProfilePage.tsx
│   ├── OrderHistoryPage.tsx
│   ├── OrderTrackingPage.tsx
│   ├── OrderSuccessPage.tsx
│   └── NotFoundPage.tsx
│
├── store/               # Redux store configuration
│   ├── store.js         # Redux store setup
│   ├── authSlice.js     # Authentication state
│   ├── cartSlice.js     # Shopping cart state
│   ├── productsSlice.js # Products & filters state
│   └── ordersSlice.js   # Orders state
│
├── services/            # API service layer
│   └── api.js           # Axios configuration & API functions
│
├── hooks/               # Custom React hooks
│   ├── useAuth.js       # Authentication hook
│   └── useCart.js       # Shopping cart hook
│
├── routes.tsx           # React Router configuration
└── App.tsx              # Main app component
```

## Features Implemented

### 1. Home Page
- Hero banner with CTA
- Features section (Free shipping, Secure payment, 24/7 support)
- Categories grid
- Featured products section
- Special offers/promotions

### 2. Product Listing Page
- Product grid with cards
- Filters (Category, Price range, Rating)
- Sorting (Newest, Price low/high, Rating)
- Search functionality
- Mobile-responsive filters
- Pagination ready

### 3. Product Details Page
- Product image gallery
- Product information (name, price, description)
- Rating and reviews
- Quantity selector
- Add to cart / Buy now buttons
- Key features list
- Shipping information
- Customer reviews section

### 4. Shopping Cart
- Cart items list
- Quantity update controls
- Remove items
- Price breakdown (subtotal, shipping, tax)
- Free shipping threshold indicator
- Proceed to checkout

### 5. Checkout Flow
- Shipping information form
- Payment method selection (COD/Online)
- Order summary
- Form validation
- Order placement

### 6. Authentication
- Login page
- Signup page
- JWT token handling (localStorage)
- Protected routes ready
- Mock authentication for demo

### 7. User Account
- Profile page with editable fields
- Order history page
- Order tracking page
- Order success confirmation

### 8. Global Features
- Responsive design (mobile-first)
- Toast notifications (success/error)
- Loading states
- Error handling
- Clean navigation
- Footer with links

## State Management

### Redux Slices

1. **authSlice** - User authentication
   - login, signup, logout
   - User profile management
   - Token handling

2. **cartSlice** - Shopping cart
   - Add/remove items
   - Update quantities
   - Calculate totals
   - Local storage sync ready

3. **productsSlice** - Product catalog
   - Fetch products
   - Filters and sorting
   - Product details
   - Categories

4. **ordersSlice** - Order management
   - Create orders
   - Order history
   - Order tracking

## API Integration

The app is structured to work with a REST API. API endpoints are defined in `/src/app/services/api.js`:

### Authentication API
- POST `/auth/login`
- POST `/auth/signup`
- POST `/auth/logout`
- GET `/auth/profile`
- PUT `/auth/profile`

### Products API
- GET `/products` - Get all products (with filters)
- GET `/products/:id` - Get product by ID
- GET `/products/category/:category` - Get by category
- GET `/categories` - Get all categories
- GET `/products/featured` - Get featured products
- GET `/products/new-arrivals` - Get new arrivals

### Cart API
- GET `/cart` - Get user's cart
- POST `/cart` - Add item to cart
- PUT `/cart/:itemId` - Update cart item
- DELETE `/cart/:itemId` - Remove cart item
- DELETE `/cart` - Clear cart

### Orders API
- POST `/orders` - Create order
- GET `/orders` - Get user's orders
- GET `/orders/:id` - Get order by ID
- GET `/orders/:id/track` - Track order

### Reviews API
- GET `/products/:id/reviews` - Get product reviews
- POST `/products/:id/reviews` - Create review

## Environment Variables

Create a `.env` file based on `.env.example`:

```bash
VITE_API_BASE_URL=https://your-api-url.com
```

## Mock Data

Currently, the app uses mock data for demonstration. To integrate with a real backend:

1. Update `VITE_API_BASE_URL` in your `.env` file
2. Remove or comment out mock data in page components
3. The Redux slices will automatically call the real API endpoints

## Running the Application

```bash
# Install dependencies (if needed)
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## Current Demo Features

- **Mock Authentication**: Any email/password combination works for login/signup
- **Local Cart**: Cart is managed locally with Redux (not persisted to API)
- **Mock Orders**: Order placement creates local mock data
- **Mock Products**: Product data is hardcoded for demo purposes

## Next Steps for Production

1. **Connect to Real API**
   - Replace mock data with API calls
   - Update environment variables
   - Handle API errors properly

2. **Add Features**
   - Wishlist functionality
   - Product reviews/ratings submission
   - Advanced search
   - Product recommendations
   - Filter by multiple categories
   - Infinite scroll for products

3. **Enhance UX**
   - Add animations
   - Improve loading states
   - Add skeleton loaders
   - Implement optimistic updates

4. **Security**
   - Implement proper JWT refresh tokens
   - Add CSRF protection
   - Secure sensitive routes
   - Add rate limiting

5. **Performance**
   - Image optimization
   - Code splitting
   - Lazy loading
   - Caching strategies

6. **Testing**
   - Unit tests for components
   - Integration tests for flows
   - E2E tests with Cypress/Playwright

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## License

MIT
